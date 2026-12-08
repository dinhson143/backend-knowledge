BK.topic({
  id: "code-defensive-validation",
  track: "code",
  section: "code-clean",
  title: "Validate ở biên & invariant",
  goal: "Validate dữ liệu ở biên và giữ invariant bằng kiểu dữ liệu",
  needs: ["code-error-handling"],
  tldr: {
    t: "Kiểm dữ liệu **một lần ở biên** (request, file, message), đổi thành kiểu có **invariant** (điều kiện luôn đúng) rồi code bên trong tin kiểu đó.",
    why: "Kiểm rải rác thì thế nào cũng sót một nhánh. Kiểu dữ liệu chỉ tạo được khi hợp lệ nên lỗi không lọt vào lõi.",
  },
  story: {
    problem: "Hàm nào cũng tự kiểm `amount > 0`, một hàm quên, đơn âm tiền lọt xuống DB.",
    idea: "Parse ở biên thành `Money` chỉ tạo được khi hợp lệ; lõi nhận `Money`, không nhận `dict`.",
    tradeoff: "Thêm nhiều class nhỏ và phải map qua lại giữa DTO với kiểu miền.",
  },
  diagrams: [
    {
      src: "content/svg/code-defensive-validation-layers.svg",
      caption: "Năm lớp kiểm từ client tới database, và bốn payload ví dụ dừng ở đâu: `-1` bị Money từ chối, `abc` và thiếu amount bị parse_money từ chối, chỉ `10.50 USD` tới được charge.",
      source: "https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html",
    },
  ],
  table: {
    head: ["Tầng", "Kiểm gì", "Lỗi thì"],
    rows: [
      {
        cells: ["Client (form, app)", "Định dạng, để báo nhanh", "Báo ngay cho người dùng"],
        why: "OWASP: kiểm ở client vượt qua được, chỉ dùng để phản hồi nhanh; server phải kiểm lại (https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html).",
      },
      {
        cells: ["Biên server (handler, consumer)", "Kiểu, định dạng, độ dài, allowlist", "Trả 400, không xử lý tiếp"],
        why: "OWASP chia hai lớp: syntactic (đúng kiểu, định dạng) và semantic (hợp lý cho nghiệp vụ, ví dụ ngày kết thúc sau ngày bắt đầu).",
      },
      ["Kiểu miền (value object)", "Invariant: `amount >= 0`, email hợp lệ", "Ném `ValueError` khi tạo"],
      ["Database", "`NOT NULL`, `UNIQUE`, `CHECK`, foreign key", "Lỗi constraint, lưới cuối cùng"],
    ],
  },
  points: [
    {
      t: "**Allowlist, không denylist** — định nghĩa cái được nhận, từ chối mọi thứ khác.",
      why: "OWASP: đừng cố nhận diện mọi chuỗi độc; chặn dấu nháy không làm câu SQL an toàn.",
    },
    {
      t: "**Validate không thay phòng thủ khác** — dữ liệu hợp lệ vẫn có thể là `O'Brien`, nên vẫn cần parameterized query và output encoding.",
      why: "OWASP tách validate khỏi phòng thủ ở chỗ dùng dữ liệu; xem `code-secure-coding`.",
    },
    {
      t: "**Giới hạn kích thước** — đặt trần cho body, số phần tử mảng, độ dài chuỗi trước khi parse.",
      why: "OWASP đặt giới hạn trước khi buffer hay parse, để input khổng lồ không tốn tài nguyên mới bị từ chối.",
    },
    {
      t: "**Từ chối dữ liệu kiểm dở** — một trường lỗi thì từ chối cả request, không lưu phần hợp lệ.",
      why: "Lưu một nửa tạo trạng thái không ai thiết kế; OWASP khuyên từ chối thay vì xử lý dữ liệu kiểm chưa xong.",
    },
    {
      t: "**Invariant trong constructor** — `__post_init__` của dataclass ném lỗi nên không tồn tại object sai.",
      why: "`__post_init__` chạy trong `__init__` sinh ra, và `dataclasses.replace` cũng gọi nó (https://docs.python.org/3/library/dataclasses.html).",
    },
    {
      t: "**Chỉ nhận trường được sửa** — bind request vào DTO riêng, không bind thẳng vào entity.",
      why: "Bind thẳng cho kẻ tấn công đặt cả `is_admin` (mass assignment) (https://cheatsheetseries.owasp.org/cheatsheets/Mass_Assignment_Cheat_Sheet.html).",
    },
  ],
  sections: [
    {
      title: "Một request đi qua các lớp kiểm",
      intro: "Request thanh toán chứa `amount` và `currency`, đi từ form tới database.",
      flow: true,
      points: [
        {
          t: "**Client kiểm để báo nhanh** — form báo lỗi định dạng ngay, nhưng server không tin kết quả này.",
          why: "Kẻ tấn công gọi thẳng API là bỏ qua được mọi kiểm tra ở client, nên OWASP chỉ coi nó là phản hồi nhanh cho người dùng (https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html).",
        },
        {
          t: "**Biên server parse** — giới hạn kích thước, rồi `parse_money` đổi `dict` thô thành `Money` hoặc ném `ValueError`.",
          why: "Đặt trần trước khi parse để input khổng lồ không tốn tài nguyên mới bị từ chối. Thiếu key hay chuỗi `abc` đều thành `ValueError`, handler đổi thành 400 và không xử lý tiếp.",
        },
        {
          t: "**Constructor giữ invariant** — `Money.__post_init__` từ chối `amount < 0` và currency ngoài allowlist.",
          why: "`__post_init__` chạy trong `__init__` sinh ra, và `dataclasses.replace` cũng gọi nó (https://docs.python.org/3/library/dataclasses.html). Vì vậy không có đường nào tạo được `Money` âm tiền.",
        },
        {
          t: "**Lõi tin kiểu** — `charge(m: Money)` không kiểm lại, vì `Money` sai không tồn tại.",
          why: "Kiểm rải rác ở từng hàm thì thế nào cũng có hàm quên. Kiểm một chỗ trong constructor làm mọi hàm nhận `Money` có precondition miễn phí.",
        },
        {
          t: "**Database là lưới cuối** — `NOT NULL`, `CHECK`, `UNIQUE`, foreign key bắt lỗi khi code phía trên có bug.",
          why: "Constraint chạy với mọi đường ghi, kể cả script sửa dữ liệu hay service khác ghi chung bảng. Lỗi constraint ở đây là dấu hiệu một lớp phía trên đã sót.",
        },
      ],
    },
    {
      title: "Ví dụ Python: parse ở biên thành kiểu có invariant",
      code: {
        lang: "python",
        lines: [
          "from dataclasses import dataclass",
          "from decimal import Decimal, InvalidOperation",
          "",
          ["@dataclass(frozen=True)", "`frozen` để invariant không bị phá sau khi tạo; xem `code-immutability`."],
          "class Money:",
          "    amount: Decimal",
          "    currency: str",
          "",
          "    def __post_init__(self):",
          ["        if self.amount < 0:", "Invariant kiểm một chỗ duy nhất."],
          "            raise ValueError(\"amount must be >= 0\")",
          ["        if self.currency not in {\"VND\", \"USD\"}:", "Allowlist, không denylist."],
          "            raise ValueError(f\"unsupported currency {self.currency!r}\")",
          "",
          ["def parse_money(raw: dict) -> Money:", "Biên: nhận `dict` thô từ JSON, trả kiểu miền."],
          "    try:",
          ["        amount = Decimal(str(raw[\"amount\"]))", "`Decimal` thay `float` cho tiền; xem `hw-numbers-float`."],
          "    except (KeyError, InvalidOperation) as e:",
          ["        raise ValueError(\"invalid amount\") from e", "Handler đổi `ValueError` thành 400."],
          "    return Money(amount, str(raw.get(\"currency\", \"\")))",
          "",
          ["def charge(m: Money) -> str:", "Lõi tin kiểu `Money`, không kiểm lại."],
          "    return f\"charge {m.amount} {m.currency}\"",
          "",
          "print(charge(parse_money({\"amount\": \"10.50\", \"currency\": \"USD\"})))",
          "for bad in ({\"amount\": \"-1\", \"currency\": \"USD\"}, {\"amount\": \"abc\"}, {\"currency\": \"VND\"}):",
          "    try:",
          "        parse_money(bad)",
          "    except ValueError as e:",
          ["        print(\"400:\", e)", "In: `amount must be >= 0`, rồi hai lần `invalid amount`."],
        ],
      },
    },
  ],
  tips: [
    "Vòng coding: nói ngay input xấu nào sẽ kiểm (rỗng, âm, quá dài) và kiểm ở đâu, rồi chỉ kiểm một chỗ.",
    "`assert` không dùng để validate input; `python -O` bỏ hẳn nó (xem `code-error-handling`).",
  ],
  cards: [
    ["Vì sao validate ở client vẫn chưa đủ?", "Client vượt qua được (gọi thẳng API). Server phải kiểm lại; client chỉ để phản hồi nhanh."],
    ["Syntactic khác semantic validation thế nào?", "Syntactic: đúng kiểu, định dạng. Semantic: hợp lý cho nghiệp vụ, như ngày kết thúc sau ngày bắt đầu."],
    ["Đã validate input thì có cần parameterized query không?", "Có. Dữ liệu hợp lệ vẫn chứa ký tự đặc biệt; validate không thay phòng thủ ở chỗ dùng dữ liệu."],
  ],
});
