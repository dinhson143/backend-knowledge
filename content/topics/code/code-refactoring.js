BK.topic({
  id: "code-refactoring",
  track: "code",
  section: "code-testing",
  title: "Refactoring & Code Smell",
  goal: "Refactor từng bước nhỏ an toàn, kể cả code legacy chưa có test",
  needs: ["code-testing-fundamentals"],
  tldr: {
    t: "**Refactoring**: đổi cấu trúc bên trong mà **không đổi hành vi quan sát được**, từng bước nhỏ, test xanh sau mỗi bước. Code smell là dấu hiệu nên xem lại.",
    why: "Fowler: hệ thống luôn chạy được sau mỗi bước refactor (https://refactoring.com/). Bước nhỏ thì test đỏ là biết ngay bước nào sai.",
  },
  story: {
    problem: "\"Refactor\" một tuần trên nhánh riêng, vừa dọn vừa sửa logic, merge xong không ai biết bug từ đâu ra.",
    idea: "Có test trước, mỗi bước vài phút, commit riêng phần refactor và phần đổi hành vi.",
    tradeoff: "Tốn thời gian viết test cho code cũ trước khi được sửa nó.",
  },
  diagrams: [
    {
      src: "content/svg/code-refactoring-loop.svg",
      caption: "Vòng refactor an toàn: test chốt hành vi, một bước nhỏ, chạy test ngay, xanh thì commit còn đỏ thì sửa hoặc hoàn tác, đổi hành vi để ở commit riêng.",
      source: "https://refactoring.com/",
    },
  ],
  table: {
    head: ["Code smell", "Refactoring thường dùng"],
    rows: [
      { cells: ["Hàm dài", "Extract Function"], why: "Fowler: smell là dấu hiệu bề mặt, thường do vấn đề sâu hơn, và không phải lúc nào cũng là lỗi (https://martinfowler.com/bliki/CodeSmell.html)." },
      ["Tên không nói lên ý", "Rename Variable, Change Function Declaration"],
      ["Nhiều tham số luôn đi cùng nhau", "Introduce Parameter Object"],
      ["`if`/`switch` theo loại lặp ở nhiều nơi", "Replace Conditional with Polymorphism"],
      ["Class làm quá nhiều việc", "Extract Class"],
      ["Điều kiện phức tạp khó đọc", "Decompose Conditional"],
      { cells: ["Data class: chỉ dữ liệu, không hành vi", "Move Function vào class đó"], why: "Tên refactoring theo catalog của Fowler (https://refactoring.com/catalog/)." },
    ],
  },
  points: [
    {
      t: "**Camp site rule**: để code tốt hơn lúc mình đến, dọn ngay khi thấy, mỗi lần vài phút.",
      why: "Fowler gọi đây là opportunistic refactoring: dọn khi đang làm việc trong vùng đó (https://martinfowler.com/bliki/OpportunisticRefactoring.html). Khi nào đáng dọn theo lãi của nợ: xem Nợ kỹ thuật & refactor an toàn.",
    },
    {
      t: "**Code legacy chưa có test**: viết test chốt hành vi hiện tại, kể cả chỗ sai, rồi refactor; sửa chỗ sai ở commit riêng.",
      why: "Phụ thuộc chậm (DB, HTTP) chặn việc viết test thì tách qua seam rồi thay bằng stub; xem Viết code dễ test. Cách chụp hành vi hiện tại: xem Characterization & Approval Test.",
    },
    "**Dùng công cụ IDE** cho rename, extract, move: công cụ đổi đủ mọi chỗ gọi, ít sai hơn sửa tay.",
  ],
  sections: [
    {
      title: "Một vòng refactor an toàn",
      flow: true,
      points: [
        {
          t: "**Chốt hành vi bằng test** — test chạy trên bản cũ phải xanh; test đỏ thì sửa cho xanh trước, rồi mới đổi cấu trúc.",
          why: "Fowler: refactor dựa vào bộ regression test tốt; vùng sắp sửa mà test yếu thì thêm một hai test trước (https://martinfowler.com/bliki/OpportunisticRefactoring.html). Ví dụ dưới chạy `cases` trên `invoice_before` trước khi tách hàm.",
        },
        {
          t: "**Làm một bước nhỏ có tên** — một refactoring trong catalog, như Extract Function `subtotal`.",
          why: "Tên refactoring theo catalog của Fowler (https://refactoring.com/catalog/). Bước vài phút thì nếu hỏng chỉ có một chỗ để nghi.",
        },
        {
          t: "**Chạy test ngay sau bước đó** — xanh thì commit; đỏ thì sửa hoặc hoàn tác đúng bước vừa làm.",
          why: "Fowler: hệ thống luôn chạy được sau mỗi bước refactor (https://refactoring.com/). Dồn nhiều bước rồi mới chạy test thì lỗi của các bước trộn vào nhau, không biết bước nào gây ra.",
        },
        {
          t: "**Lặp bước kế** — Extract Function `apply_vip`, rồi tiếp tới khi cấu trúc đủ rõ.",
          why: "Mỗi vòng để lại hệ thống chạy được, nên dừng ở vòng nào cũng merge được, không cần nhánh dài cả tuần.",
        },
        {
          t: "**Đổi hành vi ở commit riêng** — commit hoặc PR refactor riêng, sửa bug hay thêm tính năng riêng.",
          why: "Google eng-practices: refactoring nên ở change riêng, trừ dọn nhỏ như đổi tên biến cục bộ (https://google.github.io/eng-practices/review/developer/small-cls.html). Commit refactor mà test phải đổi đáp án là dấu hiệu hành vi đã đổi ngoài ý muốn.",
        },
      ],
    },
    {
      title: "Ví dụ Python: Extract Function có test chốt hành vi",
      code: {
        lang: "python",
        lines: [
          ["def invoice_before(items, vip):", "Bản cũ: tính, giảm giá, định dạng trong một hàm."],
          "    total = 0",
          "    for name, price, qty in items:",
          "        total += price * qty",
          "    if vip and total > 1000:",
          "        total = total - total // 10",
          "    return f\"TOTAL={total}\"",
          "",
          ["def subtotal(items):", "Bước 1: Extract Function, chạy test."],
          "    return sum(price * qty for _, price, qty in items)",
          "",
          ["def apply_vip(total, vip):", "Bước 2: Extract Function cho điều kiện, chạy test."],
          "    return total - total // 10 if vip and total > 1000 else total",
          "",
          "def invoice_after(items, vip):",
          "    return f\"TOTAL={apply_vip(subtotal(items), vip)}\"",
          "",
          ["cases = [", "Test chốt hành vi: chạy trên bản cũ trước khi sửa."],
          "    ([(\"a\", 600, 2)], True),",
          "    ([(\"a\", 600, 2)], False),",
          ["    ([(\"a\", 500, 2)], True),", "Biên `> 1000`: đúng 1000 thì không giảm."],
          "    ([], True),",
          "]",
          "for items, vip in cases:",
          "    assert invoice_before(items, vip) == invoice_after(items, vip)",
          ["print([invoice_after(i, v) for i, v in cases])", "In `['TOTAL=1080', 'TOTAL=1200', 'TOTAL=1000', 'TOTAL=0']`."],
        ],
      },
    },
  ],
  tips: [
    "Kể chuyện refactor trong phỏng vấn: nói test có trước, từng bước nhỏ, và cách đo kết quả (ít bug hơn, sửa nhanh hơn).",
  ],
  cards: [
    ["Refactoring khác viết lại (rewrite) thế nào?", "Refactoring giữ nguyên hành vi, đi từng bước nhỏ, hệ thống chạy được sau mỗi bước."],
    ["Code smell có luôn là lỗi không?", "Không. Smell là dấu hiệu dễ thấy, thường chỉ tới vấn đề sâu hơn, cần xem xét trước khi sửa."],
    ["Code cũ chưa có test thì refactor thế nào?", "Viết test chốt hành vi hiện tại trước, tìm seam để thay phụ thuộc, rồi refactor từng bước."],
  ],
});
