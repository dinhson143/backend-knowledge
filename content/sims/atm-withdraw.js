BK.sim({
  id: "atm-withdraw",
  title: "ATM rút tiền: lập kế hoạch tờ, trừ bank, rồi mới nhả",
  topics: ["lld-atm"],
  scenario: "Thẻ c1 có 500, khay có hai tờ 50 và năm tờ 20; khách rút 90, rồi thử rút 60 và rút 40 khi khay kẹt.",
  context: "Số liệu lấy từ code mẫu của bài, chạy bằng `python -I`: chuỗi cassette chỉ ghi kế hoạch, ATM gọi `debit` ở bank rồi mới `dispense`, nhả lỗi thì `reverse`. Bank là interface ngoài nên test dùng bank giả có `log`.",
  nodes: [
    { id: "user", x: 70, y: 60, label: "Khách", s: "thẻ c1, PIN đúng", w: 120 },
    { id: "atm", x: 400, y: 60, label: "ATM", s: "Authenticated" },
    { id: "bank", x: 670, y: 60, label: "Bank", s: "c1: 500" },
    { id: "disp", x: 290, y: 200, label: "Dispenser", s: "plan · dispense" },
    { id: "c50", x: 110, y: 310, label: "Cassette 50", s: "2 tờ" },
    { id: "c20", x: 560, y: 310, label: "Cassette 20", s: "5 tờ" },
  ],
  h: 360,
  variants: [
    {
      name: "Rút 90 thành công",
      steps: [
        {
          note: "Khách đã qua PIN nên ATM ở Authenticated và nhận `withdraw(90)`.",
          msgs: [["user", "atm", "withdraw(90)"]],
          detail: "Ở Idle hay WaitingPin, lớp cha `State` ném `ATMError` “chưa xác thực”, nên `withdraw` không cần tự kiểm PIN.",
        },
        {
          note: "Chuỗi cassette lập kế hoạch: cassette 50 lấy 1 tờ, phần còn 40 chuyển cho cassette 20 lấy 2 tờ.",
          msgs: [["atm", "disp", "plan(90)"], ["disp", "c50", "plan(90, {})"], ["c50", "c20", "plan(40, {50: 1})"], ["c20", "disp", "{50: 1, 20: 2}", "ok"]],
          set: { disp: "kế hoạch {50: 1, 20: 2}" },
          detail: "Mỗi cassette tính `k = min(amount // note, count)` và chỉ ghi vào dict `out`, không trừ `count`. Khay chưa đổi tờ nào.",
        },
        {
          note: "ATM gọi `debit(c1, 90)` ở bank: số dư từ 500 xuống 410.",
          msgs: [["atm", "bank", "debit(c1, 90)"], ["bank", "atm", "ok", "ok"]],
          set: { bank: "c1: 410 · log: debit 90" },
          detail: "Trừ trước khi nhả để máy không bao giờ nhả tiền chưa trừ. Thiếu số dư thì bank ném lỗi ở đây, kế hoạch bị bỏ và khay còn nguyên.",
        },
        {
          note: "`dispense(plan)` trừ số tờ ở từng cassette và trả `[(50, 1), (20, 2)]` cho khách.",
          msgs: [{ par: [["disp", "c50", "count −= 1"], ["disp", "c20", "count −= 2"]] }, ["atm", "user", "3 tờ: 50 + 20 + 20", "ok"]],
          set: { c50: "1 tờ", c20: "3 tờ", atm: "Authenticated · đã nhả 90" },
          good: ["user", "bank", "disp"],
          lesson: "Thứ tự kế hoạch, trừ bank, nhả tiền làm mọi lỗi trước bước nhả không để lại thay đổi nào.",
        },
      ],
    },
    {
      name: "Rút 60 bị từ chối ở kế hoạch",
      steps: [
        {
          note: "Sau lượt rút 90, khay còn một tờ 50 và ba tờ 20; khách rút tiếp 60.",
          msgs: [["user", "atm", "withdraw(60)"], ["atm", "disp", "plan(60)"]],
          set: { bank: "c1: 410", c50: "1 tờ", c20: "3 tờ" },
        },
        {
          note: "Cassette 50 lấy 1 tờ, còn 10 chuyển xuống; cassette 20 lấy 0 tờ và là cuối chuỗi nên ném lỗi.",
          msgs: [["disp", "c50", "plan(60, {})"], ["c50", "c20", "plan(10, {50: 1})"], ["c20", "atm", "ATMError: còn thiếu 10", "err"]],
          bad: ["c20"],
          detail: "Greedy không biết phía sau còn gì: ba tờ 20 lẽ ra ghép được 60. Sửa bằng DP theo số tờ là câu mở rộng của bài.",
        },
        {
          note: "ATM báo lỗi cho khách; bank chưa bị gọi và khay không đổi tờ nào.",
          msgs: [["atm", "user", "không ghép được 60", "err"]],
          set: { atm: "Authenticated · từ chối 60" },
          good: ["bank", "c50"],
          detail: "Test của bài kiểm sau lượt này số dư vẫn 410 và `counts()` vẫn `{50: 1, 20: 3}`.",
          lesson: "Lập kế hoạch không đổi state, nên lỗi ở bước này an toàn: không cần hoàn bút toán nào.",
        },
      ],
    },
    {
      name: "Khay kẹt: debit rồi reverse",
      steps: [
        {
          note: "Khay bị kẹt (`jammed = True`); khách rút 40 và kế hoạch ra 2 tờ 20.",
          msgs: [["user", "atm", "withdraw(40)"], ["atm", "disp", "plan(40)"], ["disp", "atm", "{20: 2}", "ok"]],
          set: { disp: "kẹt · kế hoạch {20: 2}", bank: "c1: 410" },
          bad: ["disp"],
          detail: "Cassette 50 tính `40 // 50 = 0` nên không ghi gì, cassette 20 lấy 2 tờ. Kế hoạch hợp lệ, cái kẹt chỉ lộ ra khi nhả.",
        },
        {
          note: "ATM trừ `debit(c1, 40)` như bình thường: số dư xuống 370.",
          msgs: [["atm", "bank", "debit(c1, 40)"], ["bank", "atm", "ok", "ok"]],
          set: { bank: "c1: 370 · log: debit 40" },
        },
        {
          note: "`dispense` ném `ATMError` “kẹt tiền” trước khi trừ tờ nào.",
          msgs: [["atm", "disp", "dispense(plan)"], ["disp", "atm", "ATMError: kẹt tiền", "err"]],
          set: { c20: "3 tờ (không đổi)" },
          bad: ["disp"],
        },
        {
          note: "ATM bắt lỗi, gọi `reverse(c1, 40)` rồi ném lại lỗi cho khách.",
          msgs: [["atm", "bank", "reverse(c1, 40)"], ["bank", "atm", "ok", "ok"], ["atm", "user", "kẹt tiền, không trừ tiền", "warn"]],
          set: { bank: "c1: 410 · log: debit 40, reverse 40" },
          good: ["bank"],
          detail: "Test của bài kiểm `bank.log[-2:] == [(\"debit\", 40), (\"reverse\", 40)]`. Mất mạng giữa chừng thì bank cần idempotency key để thử lại không trừ hai lần.",
          lesson: "Trừ trước, nhả sau, nhả lỗi thì hoàn: khách không mất tiền và máy không nhả tiền chưa trừ.",
        },
      ],
    },
  ],
});
