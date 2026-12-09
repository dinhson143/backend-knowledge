// Ranh giới: validate input ở biên và invariant bằng kiểu ở code-defensive-validation; exception hay error value
// ở code-error-handling; LSP ở solid. Topic này nói ai chịu trách nhiệm điều kiện nào và chọn assert hay exception.
BK.topic({
  id: "code-design-by-contract",
  track: "code",
  section: "code-clean",
  title: "Design by Contract & Assertion",
  goal: "Viết precondition, postcondition, invariant và chọn assert hay exception cho từng loại",
  needs: ["code-defensive-validation"],
  tldr: {
    t: "Design by contract: hàm ghi rõ **precondition** (bên gọi phải đảm bảo), **postcondition** (hàm hứa khi trả về) và **invariant** (luôn đúng giữa các lời gọi). Vi phạm chỉ thẳng bên có bug.",
    why: "Eiffel: precondition sai là bug của bên gọi, postcondition sai là bug của hàm được gọi (https://www.eiffel.org/doc/eiffel/ET-_Design_by_Contract_%28tm%29%2C_Assertions_and_Exceptions). Python và Java không có cú pháp contract, nên dùng exception cho điều kiện bên ngoài và `assert` cho giả định nội bộ.",
  },
  story: {
    problem: "Hàm `withdraw` tự kiểm số dư, bên gọi kiểm lại, chỗ khác bỏ qua; số dư âm lọt ra, không rõ lỗi của ai.",
    idea: "Ghi hợp đồng: bên gọi lo precondition, hàm lo postcondition, class giữ invariant; vi phạm chỉ ra bên phải sửa.",
    tradeoff: "Kiểm contract lúc chạy tốn CPU, và `assert` có thể bị tắt nên không thay được kiểm tra input.",
  },
  diagrams: [
    {
      src: "content/svg/code-design-by-contract-withdraw.svg",
      caption: "Lời gọi `withdraw(30)` trên số dư 100 đi qua precondition, kiểm nghiệp vụ, đổi trạng thái, postcondition và invariant, mỗi chỗ kiểm ghi rõ vi phạm là bug của ai và còn chạy khi `python -O` không.",
      source: "https://www.eiffel.org/doc/eiffel/ET-_Design_by_Contract_%28tm%29%2C_Assertions_and_Exceptions",
    },
  ],
  table: {
    head: ["Loại", "Ai chịu trách nhiệm", "Kiểm khi nào", "Vi phạm nghĩa là"],
    rows: [
      {
        cells: ["Precondition", "Bên gọi (client)", "Khi vào hàm", "Bên gọi có bug"],
        why: "Eiffel viết bằng `require`; thân routine không cần tự kiểm lại điều đã có trong precondition (https://www.eiffel.org/doc/eiffel/ET-_Design_by_Contract_%28tm%29%2C_Assertions_and_Exceptions). Với API public trong Python hay Java, bên gọi không tin được, nên vẫn kiểm bằng exception.",
      },
      {
        cells: ["Postcondition", "Hàm được gọi (supplier)", "Khi hàm trả về", "Hàm có bug"],
        why: "Eiffel viết bằng `ensure`; `old x` là giá trị của `x` lúc vào hàm, chỉ dùng được trong `ensure`. Python hay Java phải tự lưu giá trị cũ vào biến trước khi đổi.",
      },
      {
        cells: ["Invariant", "Class", "Sau constructor, trước và sau mỗi method public", "Class có bug"],
        why: "Eiffel: constructor phải thiết lập invariant, mọi routine public phải giữ nó, và invariant được cộng ngầm vào pre và postcondition của các routine đó. Hướng dẫn Java đặt `assert balanced();` ngay trước khi mỗi method public hay constructor trả về (https://docs.oracle.com/javase/8/docs/technotes/guides/language/assert.html).",
      },
    ],
  },
  table2Title: "Dùng assert hay exception?",
  table2: {
    head: ["Tình huống", "Dùng", "Lý do"],
    rows: [
      {
        cells: ["Tham số của hàm public, input người dùng", "Exception: `ValueError`, `IllegalArgumentException`", "Phải chạy kể cả khi assert bị tắt."],
        why: "Hướng dẫn Java: kiểm tham số là một phần contract của method public, phải giữ dù assert bật hay tắt, và assert không ném đúng loại exception (https://docs.oracle.com/javase/8/docs/technotes/guides/language/assert.html).",
      },
      {
        cells: ["Precondition của hàm private", "`assert`", "Bên gọi là code của chính module."],
        why: "Hướng dẫn Java cho phép assert precondition ở method không public, vì tác giả class kiểm soát mọi chỗ gọi.",
      },
      {
        cells: ["Postcondition, invariant nội bộ", "`assert`", "Sai là bug của chính module, không phải của bên gọi."],
        why: "Hướng dẫn Java dùng assert cho postcondition, kể cả trong method public, và cho class invariant. Chỗ nào bạn định viết comment về một giả định thì có thể thay bằng assert.",
      },
      {
        cells: ["Nhánh không bao giờ được tới", "`raise AssertionError(x)`, Java `throw new AssertionError(x)`", "Biến giả định ngầm thành lỗi rõ ràng."],
        why: "Hướng dẫn Java đặt `assert false` ở `default` của `switch`; chỗ compiler coi là unreachable thì `throw new AssertionError`, lệnh này chạy cả khi assert tắt. Python có `assert_never` cho cùng mục đích; xem Type Narrowing & Exhaustiveness.",
      },
      {
        cells: ["Việc chương trình cần làm", "Không đặt trong `assert`", "Assert bị tắt thì việc đó biến mất."],
        why: "Ví dụ trong hướng dẫn Java: `assert names.remove(null);` làm mất lệnh remove khi assert tắt. Cách đúng là gán kết quả vào biến rồi assert biến đó.",
      },
    ],
  },
  points: [
    {
      t: "**Python bỏ `assert` khi chạy `-O`**: `__debug__` thành `False` và compiler không sinh code cho câu `assert`.",
      why: "Biểu thức trong `assert` không được tính, nên nó không được có side effect (https://docs.python.org/3/reference/simple_stmts.html#the-assert-statement). Giá trị `__debug__` cố định khi interpreter khởi động và không gán lại được. Chuyện validate input bằng `if` + `raise` xem Error Handling.",
    },
    {
      t: "**Java tắt `assert` mặc định**: chạy `java -ea` mới kiểm; `-da` tắt riêng một package hay class.",
      why: "Trang lệnh `java` ghi assertion tắt ở mọi package và class nếu không bật (https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html). JLS 14.10: assert đang tắt không tính cả hai biểu thức (https://docs.oracle.com/javase/specs/jls/se21/html/jls-14.html#jls-14.10). `-ea` không đối số không áp vào system class; dùng `-esa`.",
    },
    {
      t: "**Assertion fail là bug**: đừng bắt nó để chạy tiếp; Java `AssertionError` là `Error`, không phải `RuntimeException`.",
      why: "Hướng dẫn Java chọn lớp cha `Error` để chương trình không cố phục hồi (https://docs.oracle.com/javase/8/docs/technotes/guides/language/assert.html). Python `AssertionError` kế thừa `Exception` (https://docs.python.org/3/library/exceptions.html#exception-hierarchy), nên một `except Exception` rộng cũng nuốt nó và giấu bug.",
    },
    {
      t: "**Bật assert khi chạy test**: test Python chạy không có `-O`; Maven Surefire bật `-ea` sẵn.",
      why: "Surefire có `enableAssertions` mặc định `true` cho JVM chạy test (https://maven.apache.org/surefire/maven-surefire-plugin/test-mojo.html). Nhờ vậy postcondition và invariant được kiểm trên mọi test case mà production không tốn CPU.",
    },
    {
      t: "**Subclass không đòi hỏi hơn cha**: precondition chỉ được nới, postcondition chỉ được siết.",
      why: "Eiffel ép luật này: `require else` nối điều kiện mới bằng OR nên chỉ làm yếu, `ensure then` nối bằng AND nên chỉ làm mạnh (https://www.eiffel.org/doc/eiffel/ET-_Inheritance). Invariant của mọi lớp cha áp luôn cho lớp con. Đây là LSP viết thành hợp đồng; xem SOLID.",
    },
    {
      t: "**Đưa invariant vào kiểu khi được**: constructor từ chối giá trị sai thì không cần assert rải rác.",
      why: "Object sai không tạo ra được thì mọi hàm nhận nó đều có precondition miễn phí; xem Validate ở biên & invariant. Assert dành cho invariant khó viết thành kiểu, như quan hệ giữa hai field.",
    },
  ],
  sections: [
    {
      title: "Một lời gọi withdraw đi qua contract",
      intro: "Gọi `acc.withdraw(30)` khi số dư là 100, theo đúng thứ tự kiểm trong method.",
      flow: true,
      points: [
        {
          t: "**Kiểm precondition** — `amount <= 0` thì ném `ValueError`, vì đây là API public.",
          why: "Bên gọi API public không tin được, và `assert` biến mất khi chạy `python -O`, nên tham số public luôn kiểm bằng exception (https://docs.oracle.com/javase/8/docs/technotes/guides/language/assert.html). Vi phạm ở đây là bug của bên gọi.",
        },
        {
          t: "**Tách tình huống nghiệp vụ** — số dư không đủ thì ném `InsufficientFunds`, không dùng `assert`.",
          why: "Thiếu tiền xảy ra hợp lệ trong vận hành, không phải bug của ai, nên caller cần một exception riêng để xử lý. Dùng `assert` thì tình huống này lọt qua khi assert bị tắt.",
        },
        {
          t: "**Lưu giá trị cũ rồi đổi** — `old = balance` trước khi trừ, số dư từ 100 thành 70.",
          why: "Eiffel có `old x` trong `ensure` để đọc giá trị lúc vào hàm; Python và Java không có, nên phải tự lưu vào biến trước khi đổi.",
        },
        {
          t: "**Assert postcondition** — `balance == old - amount`; sai là bug của chính `withdraw`.",
          why: "Postcondition là lời hứa của hàm được gọi, nên kiểm nội bộ bằng `assert`. Test chạy không có `-O`, nên mọi test case đều kiểm lời hứa này mà production không tốn CPU.",
        },
        {
          t: "**Assert invariant** — `balance >= 0` phải đúng sau constructor và mọi method public.",
          why: "Eiffel cộng invariant ngầm vào pre và postcondition của mọi routine public; hướng dẫn Java đặt `assert balanced();` ngay trước khi method public trả về. Sai ở đây là bug của class.",
        },
      ],
    },
    {
      title: "Ví dụ Python: exception cho bên ngoài, assert cho bên trong",
      code: {
        lang: "python",
        lines: [
          "class InsufficientFunds(Exception):",
          "    pass",
          "",
          "class Account:",
          "    def __init__(self, balance: int):",
          ["        if balance < 0:", "Precondition của API public: luôn kiểm bằng exception."],
          "            raise ValueError(f\"balance phải >= 0, nhận {balance}\")",
          "        self._balance = balance",
          ["        assert self._invariant(), \"invariant\"", "Constructor thiết lập invariant."],
          "",
          "    def _invariant(self) -> bool:",
          "        return self._balance >= 0",
          "",
          "    def withdraw(self, amount: int) -> int:",
          "        if amount <= 0:",
          "            raise ValueError(f\"amount phải > 0, nhận {amount}\")",
          ["        if amount > self._balance:", "Thiếu tiền là tình huống nghiệp vụ, không phải bug: ném exception riêng."],
          "            raise InsufficientFunds(amount)",
          ["        old = self._balance", "Tự lưu giá trị cũ, thay cho `old` của Eiffel."],
          "        self._balance -= amount",
          ["        assert self._balance == old - amount, \"postcondition\"", "Sai ở đây là bug của chính `withdraw`."],
          "        assert self._invariant(), \"invariant\"",
          "        return self._balance",
          "",
          "if __name__ == \"__main__\":",
          "    acc = Account(100)",
          ["    print(acc.withdraw(30))", "In `70`."],
          "    try:",
          "        acc.withdraw(500)",
          "    except InsufficientFunds as e:",
          ["        print(\"InsufficientFunds\", e)", "In `InsufficientFunds 500`, có hay không có `-O`."],
          ["    print(\"__debug__ =\", __debug__)", "`True` khi chạy `python`, `False` khi chạy `python -O`: hai assert trên không còn."],
        ],
      },
    },
  ],
  tips: [
    "Vòng LLD: nói invariant của class trước, rồi chỉ method nào có thể phá nó và kiểm ở đâu.",
    "Hỏi assert hay exception: input từ ngoài dùng exception; giả định nội bộ dùng assert, vì assert có thể bị tắt.",
  ],
  cards: [
    ["Precondition sai là bug của ai?", "Của bên gọi. Postcondition sai là bug của hàm được gọi; invariant sai là bug của class."],
    ["Vì sao không kiểm tham số public bằng `assert`?", "Assert biến mất khi chạy `python -O` hoặc JVM không có `-ea`, nên kiểm tra mất đúng ở production."],
    ["Subclass override method thì contract được đổi thế nào?", "Precondition chỉ được nới, postcondition chỉ được siết, invariant của cha vẫn phải giữ; làm ngược là phá LSP."],
  ],
});
