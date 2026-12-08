// Ranh giới: loại test và test double ở code-testing-fundamentals; dữ liệu test (fixture, Object Mother, builder)
// ở code-advanced-testing; fixture và parametrize chi tiết ở py-pytest. Topic này nói cách viết một test đọc là hiểu.
BK.topic({
  id: "code-readable-tests",
  track: "code",
  section: "code-testing",
  title: "Test dễ đọc: AAA, tên test, DAMP",
  goal: "Viết test đọc là hiểu: tên theo hành vi, chia Arrange–Act–Assert, lặp có chủ đích",
  needs: ["code-testing-fundamentals"],
  tldr: {
    t: "Test dễ đọc khi **mỗi test một hành vi**, tên nói hành vi đó, thân chia **Arrange–Act–Assert** và chứa đủ giá trị quyết định kết quả. Trong test, ưu tiên **DAMP** (rõ nghĩa) hơn DRY.",
    why: "SWE at Google chương 12: test phải đủ (thân chứa mọi thông tin cần để hiểu kết quả) và gọn (không có chi tiết thừa). DAMP là Descriptive And Meaningful Phrases; một chút lặp được chấp nhận nếu làm test đơn giản và rõ hơn (https://abseil.io/resources/swe-book/html/ch12.html).",
  },
  story: {
    problem: "`test_discount` có vòng lặp và tự tính kỳ vọng; đỏ lúc nửa đêm, người trực đọc mãi không biết luật nào hỏng.",
    idea: "Mỗi luật một test có tên là câu, thân đọc thẳng từ trên xuống, thông báo lỗi nói kỳ vọng và thực tế.",
    tradeoff: "Nhiều test hơn và code test lặp lại; đổi API thì sửa nhiều chỗ, nên vẫn cần helper dựng dữ liệu.",
  },
  diagrams: [
    {
      src: "content/svg/code-readable-tests-before-after.svg",
      caption: "Cùng hàm apply_discount: test khó đọc có tên chung chung, vòng lặp và kỳ vọng chép công thức; test dễ đọc có tên là câu, khối Arrange–Act–Assert và kỳ vọng literal kèm message.",
      source: "https://abseil.io/resources/swe-book/html/ch12.html",
    },
  ],
  table: {
    head: ["Nguyên tắc", "Làm thế nào", "Dấu hiệu vi phạm"],
    rows: [
      {
        cells: ["Một hành vi mỗi test", "Viết test theo hành vi, không theo method", "Tên test phải dùng chữ \"and\" mới tả hết"],
        why: "Google: thay vì một test cho mỗi method, viết một test cho mỗi hành vi; tên cần \"and\" là dấu hiệu đang test nhiều hành vi (https://abseil.io/resources/swe-book/html/ch12.html).",
      },
      {
        cells: ["Tên tả hành vi", "Ghi hành động và kết quả mong đợi", "`test_withdraw`, `test1`, `test_discount`"],
        why: "Ví dụ của Google: `shouldNotAllowWithdrawalsWhenBalanceIsEmpty` đọc thành câu \"BankAccount should not allow withdrawals when balance is empty\". Python viết kiểu snake case: `test_withdraw_rejected_when_balance_empty`.",
      },
      {
        cells: ["Arrange–Act–Assert", "Ba khối tách rõ: dựng dữ liệu, gọi một hành vi, kiểm kết quả", "Gọi hàm cần test ngay bên trong câu assert"],
        why: "Google gọi ba khối này là given, when, then; Arrange–Act–Assert là cùng một cấu trúc. Gộp khối when vào then làm test kém rõ. Test kiểm từng bước của một quy trình nhiều bước thì được xen kẽ when và then.",
      },
      {
        cells: ["Không có logic trong test", "Code chạy thẳng, kỳ vọng là giá trị literal", "`for`, `if`, tự tính kỳ vọng bằng công thức"],
        why: "Google: nếu thấy cần test để kiểm test thì đã có gì sai; chọn code thẳng thay vì logic khéo. Tính kỳ vọng bằng đúng công thức của code thì bug được chép sang test và test vẫn xanh. Nhiều input cho cùng hành vi thì dùng `parametrize` thay vòng `for`. Xem Testing with pytest.",
      },
      {
        cells: ["Thông báo lỗi rõ", "Nói kỳ vọng, thực tế và tham số liên quan", "Chỉ thấy `AssertionError`, phải mở code mới hiểu"],
        why: "Google: thông báo lỗi nói rõ kết quả mong muốn, kết quả thật và tham số liên quan. pytest đã in giá trị của lời gọi và phép so sánh; message tự viết được in cạnh phần đó (https://docs.pytest.org/en/stable/how-to/assert.html).",
      },
      {
        cells: ["Đủ và gọn", "Giá trị quyết định kết quả nằm ngay trong thân test", "Giá trị quan trọng giấu trong setup hay hằng dùng chung"],
        why: "Google: setup giấu chi tiết quan trọng làm test khó hiểu; test quan tâm giá trị nào thì ghi thẳng giá trị đó.",
      },
    ],
  },
  table2Title: "DRY hay DAMP cho từng phần của test",
  table2: {
    head: ["Phần của test", "Nghiêng về", "Vì sao"],
    rows: [
      {
        cells: ["Giá trị quyết định kết quả", "DAMP: ghi thẳng trong test", "Người đọc không phải nhảy sang file khác để hiểu."],
        why: "Google: hằng dùng chung tên mơ hồ làm khó hiểu vì sao test chọn giá trị đó (https://abseil.io/resources/swe-book/html/ch12.html).",
      },
      {
        cells: ["Dựng object cần test và collaborator", "DRY: setup hoặc fixture", "Phần này không quyết định kết quả của từng test."],
        why: "Google: setup dùng tốt nhất để dựng object cần test và collaborator của nó. Fixture của pytest: xem Testing with pytest.",
      },
      {
        cells: ["Dữ liệu nhiều field", "Helper hoặc builder có default", "Test chỉ ghi field nó quan tâm."],
        why: "Google khuyên helper cho phép người viết chỉ ghi giá trị họ quan tâm. Builder và factory: xem Property, Mutation & Snapshot Test.",
      },
      {
        cells: ["Kiểm tra lặp lại nhiều test", "Helper assert một sự thật", "Helper kiểm cả chục điều thì đỏ không rõ điều nào."],
        why: "Google: helper kiểm tra tốt nhất assert một sự thật về input của nó; helper kiểm mọi thứ cho mọi test là thói quen xấu.",
      },
    ],
  },
  points: [
    {
      t: "**Test đỏ phải tự giải thích**: đọc tên test và thông báo lỗi là biết luật nào hỏng.",
      why: "Google: test thường sống lâu hơn người viết nó, và tốc độ chẩn đoán test đỏ phụ thuộc độ rõ của test (https://abseil.io/resources/swe-book/html/ch12.html). Việc đầu tiên khi test đỏ là xác định lỗi nằm ở code hay ở test.",
    },
  ],
  sections: [
    {
      title: "Ví dụ Python: cùng một hàm, hai cách viết test",
      code: {
        lang: "python",
        lines: [
          "def apply_discount(total, code):",
          "    if code == \"SALE10\":",
          "        return round(total * 0.9)",
          "    return total",
          "",
          ["def test_discount():", "Khó đọc: tên chung chung, hai luật trong một test."],
          "    for total in (100, 250):",
          "        for code in (\"SALE10\", \"BAD\"):",
          ["            expected = round(total * 0.9) if code == \"SALE10\" else total", "Chép lại công thức của code: code sai thì test sai theo."],
          "            assert apply_discount(total, code) == expected",
          "",
          ["def test_sale10_takes_10_percent_off():", "Tên là câu tả một luật."],
          ["    total = 250", "Arrange"],
          ["    result = apply_discount(total, \"SALE10\")", "Act: đúng một lời gọi."],
          ["    assert result == 225, f\"SALE10 trên 250 phải còn 225, nhận {result}\"", "Assert với giá trị literal và message nói kỳ vọng."],
          "",
          "def test_unknown_code_keeps_total_unchanged():",
          "    assert apply_discount(250, \"BAD\") == 250",
        ],
      },
    },
  ],
  tips: [
    "Vòng coding: đặt tên test theo kịch bản trước khi viết thân, rồi đọc to danh sách tên như danh sách luật.",
    "Hỏi DRY hay DAMP trong test: code thường nghiêng DRY; test nghiêng DAMP vì người đọc phải hiểu ngay trong một màn hình.",
  ],
  cards: [
    ["DAMP là gì, khác DRY ở đâu?", "Descriptive And Meaningful Phrases: chấp nhận lặp trong test để mỗi test tự đọc hiểu. Google coi DAMP bổ sung cho DRY, không thay."],
    ["Vì sao không tính kỳ vọng bằng công thức trong test?", "Công thức sai giống code thì test vẫn xanh; kỳ vọng literal bắt được lỗi đó."],
    ["Setup chung nên chứa gì?", "Dựng object cần test và collaborator; giá trị quyết định kết quả thì ghi thẳng trong từng test."],
  ],
});
