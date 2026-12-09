BK.topic({
  id: "code-clean-naming",
  track: "code",
  section: "code-clean",
  title: "Đặt tên & hàm nhỏ",
  goal: "Đặt tên rõ nghĩa và tách hàm theo một mức trừu tượng",
  tldr: {
    t: "**Tên nói ý định**, không nói kiểu. **Hàm nhỏ**, làm một việc ở một mức trừu tượng. Tên dài tỉ lệ với phạm vi: `i` ổn trong vòng lặp ngắn.",
    why: "Code được đọc nhiều hơn được viết; tên tốt giúp khỏi đọc thân hàm. Google style: hàm quá khoảng 40 dòng thì cân nhắc tách (https://google.github.io/styleguide/pyguide.html).",
  },
  story: {
    problem: "Hàm `process(data, flag)` 120 dòng làm năm việc, sửa một phần phải đọc cả hàm.",
    idea: "Đặt tên theo nghiệp vụ và tách hàm để hàm ngoài đọc như mục lục.",
    tradeoff: "Tách quá tay sinh chuỗi hàm 2 dòng; tên con không rõ hơn code thì giữ inline.",
  },
  diagrams: [
    {
      src: "content/svg/code-clean-naming-abstraction-levels.svg",
      caption: "Hàm `process(data, flag)` trộn SQL, phí ship và email trong một thân; sau khi tách, `checkout(order)` chỉ gọi các bước có tên ở cùng một mức, chi tiết nằm trong hàm con.",
      source: "https://refactoring.com/catalog/extractFunction.html",
    },
  ],
  table: {
    head: ["Loại tên", "Quy ước Python (PEP 8)", "Ví dụ tốt / tránh"],
    rows: [
      {
        cells: ["Hàm, biến", "Viết thường, nối từ bằng `_`.", "`retry_count` / `retryCnt`"],
        why: "PEP 8: tên hàm viết thường, nối bằng `_` (https://peps.python.org/pep-0008/#naming-conventions).",
      },
      {
        cells: ["Class", "Mỗi từ viết hoa chữ đầu, không có `_`.", "`InvoiceRepository` / `invoice_repo`"],
        why: "Nhìn `Invoice(...)` là biết tạo object, `invoice(...)` là gọi hàm.",
      },
      ["Hằng số cấp module", "Viết hoa toàn bộ, nối từ bằng `_`.", "`MAX_RETRIES = 3` / số 3 rải rác"],
      {
        cells: ["Exception", "Thêm hậu tố `Error` nếu là lỗi.", "`PaymentDeclinedError` / `PaymentProblem`"],
        why: "Google style thêm: không lặp tên module như `foo.FooError` (https://google.github.io/styleguide/pyguide.html).",
      },
      {
        cells: ["Boolean", "Đặt tên đọc như câu hỏi có/không.", "`is_active` / `flag`"],
        why: "Quy ước phổ biến, không phải luật PEP 8. `if user.is_active:` đọc thành câu.",
      },
      {
        cells: ["Một ký tự", "Chỉ dùng trong phạm vi rất hẹp.", "`i`, `e` / không dùng `l`, `O`, `I`"],
        why: "PEP 8 cấm `l`, `O`, `I` vì dễ nhầm với 1 và 0.",
      },
    ],
  },
  points: [
    {
      t: "**Tên nói ý định** — `active_users` thay vì `user_list`; cần comment giải thích biến thì đổi tên trước.",
      why: "Đổi `list` sang `set` mà tên vẫn là `user_list` thì tên thành sai.",
    },
    "**Không viết tắt mơ hồ**: `customer_count` thay vì `cust_cnt`; chỉ viết tắt thứ cả ngành hiểu (`url`, `id`).",
    "**Hàm động từ, class danh từ** — `send_email()`, `PriceCalculator`; hàm trả bool đặt như câu hỏi, `is_expired()`.",
    {
      t: "**Một hàm, một mức trừu tượng**: `checkout()` gọi `reserve_stock()`, `charge()`, `send_receipt()`, không tự nối chuỗi SQL.",
      why: "Mỗi dòng là một bước có tên, nên đọc hàm ngoài là hiểu luồng chính.",
    },
    {
      t: "**Extract Function**: đoạn có comment `# tính phí ship` thì tách thành `shipping_fee(order)`.",
      why: "Comment lỗi thời không ai biết; tên hàm hiện ở chỗ gọi nên sai là thấy (https://refactoring.com/catalog/extractFunction.html).",
    },
    {
      t: "**Tránh flag argument**: tách `book(customer, True)` thành hai hàm, hoặc bắt keyword: `def book(customer, *, premium=False)`.",
      why: "`book(martin, False)` buộc người đọc nhớ `False` nghĩa gì (https://martinfowler.com/bliki/FlagArgument.html). Dấu `*` bắt tham số sau truyền bằng tên (https://docs.python.org/3/tutorial/controlflow.html#special-parameters).",
    },
    {
      t: "**Tách hỏi và làm**: query trả giá trị, không đổi state. Quá 3–4 tham số đi cùng nhau thì gom thành `dataclass`.",
      why: "Query ngầm đổi state gây bug khi ai đó gọi hai lần (https://martinfowler.com/bliki/CommandQuerySeparation.html). `dataclass` tự sinh `__init__`, `__eq__` (https://docs.python.org/3/library/dataclasses.html).",
    },
  ],
  sections: [
    {
      title: "Trước và sau khi tách",
      table: {
        head: ["Trước", "Sau", "Vì sao tốt hơn"],
        rows: [
          ["`def proc(d, f):`", "`def send_payment_reminders(path):`", "Tên nói kết quả; hàm con test riêng"],
          ["`if u.s == 2 and ...`", "`if user.is_suspended():`", "Ý định đọc được ngay"],
          ["`res = []` … `return res`", "`overdue = []` … `return overdue`", "Dễ thấy khi trả nhầm danh sách"],
          ["`save(user, validate=True, notify=False)`", "`save(user)`; `save_and_notify(user)`", "Bỏ flag; validate không thể quên"],
        ],
      },
    },
  ],
  tips: [
    "Trong vòng coding, đặt tên đúng ngay (`left`, `window_count`), vì không ai kịp quay lại đổi tên.",
    "Bí tên hàm thì nói to nó làm gì; câu có chữ \"và\" nghĩa là hàm đang làm hai việc.",
  ],
  cards: [
    ["Vì sao `user_list` là tên kém?", "Nó nói kiểu, không nói ý định, và thành sai khi đổi sang `set`. Tên tốt: `active_users`."],
    ["Thay flag argument bằng gì?", "Hai hàm có tên riêng, hoặc tham số keyword-only để chỗ gọi ghi rõ `premium=True`."],
    ["Khi nào không nên tách hàm?", "Khi tên hàm con không rõ hơn chính đoạn code, hoặc phải nhảy qua nhiều hàm 1–2 dòng mới hiểu."],
  ],
});
