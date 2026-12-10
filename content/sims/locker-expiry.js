BK.sim({
  id: "locker-expiry",
  title: "Locker: mã quá hạn, nhân viên dọn, và lỗi quên xoá token",
  topics: ["lld-amazon-locker"],
  scenario: "Gói trong M2 nằm quá 7 ngày, khách nhập mã thì bị từ chối, nhân viên gọi `open_expired()`; so bản xoá token với bản quên xoá.",
  context: "Mã hết hạn sau 7 ngày, `redeem` ném lỗi trước khi giải phóng ngăn, hàng nằm lại tới khi nhân viên dọn (https://www.hellointerview.com/learn/low-level-design/problem-breakdowns/amazon-locker). Số liệu lấy từ code mẫu của topic này (viết lại từ bài Hello Interview, thêm lock cho `Locker` và xoá token khi dọn), chạy bằng `python -I` với đồng hồ tiêm vào; bản lỗi chỉ bỏ dòng `del self._tokens[t.code]`.",
  nodes: [
    { id: "carrier", x: 100, y: 60, label: "Carrier" },
    { id: "cust", x: 100, y: 170, label: "Khách" },
    { id: "staff", x: 100, y: 280, label: "Nhân viên" },
    { id: "locker", x: 380, y: 170, label: "Locker", s: "_tokens: A, Y" },
    { id: "m1", x: 670, y: 90, label: "Ngăn M1", s: "gói A, còn hạn" },
    { id: "m2", x: 670, y: 250, label: "Ngăn M2", s: "gói Y, ngày 8" },
  ],
  h: 320,
  variants: [
    {
      name: "open_expired() xoá token",
      steps: [
        {
          note: "Ngày 8, khách nhập mã của gói Y: `redeem` thấy `now ≥ expires_at` nên ném `TokenExpired`.",
          msgs: [["cust", "locker", "pickup(mã Y)"], ["locker", "cust", "TokenExpired", "err"]],
          set: { m2: "gói Y, vẫn khoá" },
          detail: "`redeem` kiểm `used` trước rồi mới kiểm hạn, và ném lỗi trước `release()`. Ngăn không bị đánh dấu trống khi hàng còn bên trong.",
        },
        {
          note: "Nhân viên gọi `open_expired()`: token Y chưa dùng và đã hết hạn nên bị xoá, M2 được giải phóng và mở.",
          msgs: [["staff", "locker", "open_expired()"], ["locker", "m2", "release() + open()"], ["locker", "staff", "[\"M2\"]", "ok"]],
          set: { locker: "_tokens: A", m2: "trống" },
          good: ["m2"],
          detail: "Mọi bước nằm trong lock của `Locker`, nên không carrier nào chen vào giữa lúc tìm và giải phóng.",
        },
        {
          note: "Carrier gửi gói C cỡ MEDIUM; M1 đang có hàng nên C vào M2.",
          msgs: [["carrier", "locker", "deposit(MEDIUM)"], ["locker", "m2", "occupy()"], ["locker", "carrier", "mã C", "ok"]],
          set: { locker: "_tokens: A, C", m2: "gói C" },
        },
        {
          note: "Lần dọn sau không còn token Y nên trả `[]`; khách nhập lại mã Y nhận `InvalidToken`.",
          msgs: [["staff", "locker", "open_expired()"], ["locker", "staff", "[]", "ok"], ["cust", "locker", "pickup(mã Y)"], ["locker", "cust", "InvalidToken", "err"]],
          good: ["m2", "locker"],
          lesson: "Xoá token lúc dọn là cách đánh dấu việc đã xong, nên lần dọn sau không đụng lại ngăn đã có chủ mới.",
        },
      ],
    },
    {
      name: "Quên xoá token",
      steps: [
        {
          note: "Ngày 8, `pickup(mã Y)` vẫn ném `TokenExpired` như bản đúng.",
          msgs: [["cust", "locker", "pickup(mã Y)"], ["locker", "cust", "TokenExpired", "err"]],
        },
        {
          note: "`open_expired()` giải phóng và mở M2 nhưng **giữ** token Y trong `_tokens`.",
          msgs: [["staff", "locker", "open_expired()"], ["locker", "m2", "release() + open()"], ["locker", "staff", "[\"M2\"]", "ok"]],
          set: { locker: "_tokens: A, Y (sót)", m2: "trống" },
          bad: ["locker"],
        },
        {
          note: "Carrier gửi gói C vào M2 như bình thường.",
          msgs: [["carrier", "locker", "deposit(MEDIUM)"], ["locker", "m2", "occupy()"], ["locker", "carrier", "mã C", "ok"]],
          set: { locker: "_tokens: A, Y (sót), C", m2: "gói C" },
        },
        {
          note: "Lần dọn sau gặp lại token Y, vẫn chưa dùng và hết hạn, nên mở M2 và đánh dấu trống dù gói C còn bên trong.",
          msgs: [["staff", "locker", "open_expired()"], ["locker", "m2", "release() + open()", "err"], ["locker", "staff", "[\"M2\"]", "warn"]],
          set: { m2: "gói C · occupied=False" },
          bad: ["m2", "staff"],
          detail: "Nhân viên mở M2 và có thể mang gói C đi như hàng quá hạn. Khách nhập lại mã Y vẫn nhận `TokenExpired` thay vì `InvalidToken`.",
        },
        {
          note: "Carrier gửi gói D: `deposit` chọn M2 vì cờ báo trống, trong khi gói C vẫn nằm đó.",
          msgs: [["carrier", "locker", "deposit(MEDIUM)"], ["locker", "m2", "occupy()", "err"], ["locker", "carrier", "mã D", "warn"]],
          set: { m2: "gói C + mã D cho cùng ngăn" },
          bad: ["m2", "carrier"],
          detail: "Bản đúng ở cùng thời điểm ném `NoCompartment` vì cả M1 lẫn M2 đều có hàng.",
          lesson: "Token sót lại biến một lần dọn thành nhiều lần dọn, và lần sau giải phóng nhầm ngăn đang chứa gói mới.",
        },
      ],
    },
  ],
});
