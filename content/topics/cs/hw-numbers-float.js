BK.topic({
  id: "hw-numbers-float",
  track: "cs",
  section: "cs-arch",
  title: "Integer, Float & Decimal",
  goal: "Chọn kiểu số đúng cho tiền và bộ đếm, tránh overflow và sai số float",
  tldr: {
    t: "Integer đúng nhưng **tràn**, float rộng nhưng `0.1 + 0.2 != 0.3`, Decimal chính xác. Tiền dùng Decimal hoặc integer đơn vị nhỏ nhất; đo lường dùng float, so bằng sai số.",
    why: "Float chỉ có 53 bit chính xác, 1/10 thành `3602879701896397 / 2 ** 55` (https://docs.python.org/3/tutorial/floatingpoint.html). Với tiền, \"gần đúng\" là lỗi đối soát.",
  },
  story: {
    problem: "Giá lưu bằng `float`, `int(19.99 * 100)` ra `1998`, báo cáo tháng lệch vài đồng với ngân hàng.",
    idea: "Chọn kiểu theo bất biến: tiền cần chính xác, bộ đếm cần không tràn, số đo chấp nhận sai số.",
    tradeoff: "Decimal chậm hơn và phải chọn cách làm tròn; integer đơn vị nhỏ phải biết số chữ số lẻ.",
  },
  table: {
    head: ["Kiểu", "Lưu thế nào", "Hỏng thế nào", "Dùng cho"],
    rows: [
      {
        cells: ["Integer cố định (`int32`, `int64`)", "Two's complement: −2ⁿ⁻¹ … 2ⁿ⁻¹−1", "Tràn: Java quay vòng, C là UB", "Bộ đếm, id, tiền đơn vị nhỏ nhất"],
        why: "Java không báo tràn, `Integer.MAX_VALUE + 1` thành `-2147483648` (https://docs.oracle.com/javase/specs/jls/se21/html/jls-4.html#jls-4.2.2). C tràn signed là UB, compiler có thể bỏ luôn phép kiểm tra (https://en.cppreference.com/w/c/language/operator_arithmetic). Xem Memory Safety & Undefined Behavior.",
      },
      {
        cells: ["Python `int`", "Độ dài tuỳ ý", "Không tràn, chỉ chậm dần", "Mọi số nguyên trong Python"],
        why: "Unlimited precision (https://docs.python.org/3/library/stdtypes.html#numeric-types-int-float-complex). Nhưng ghi sang `BIGINT`, numpy hay JSON cho JavaScript thì gặp giới hạn bên kia.",
      },
      {
        cells: ["Float (`double`, IEEE 754 binary64)", "Dấu + mũ + 53 bit significand", "Sai 0.1; trên 2⁵³ mất chính xác; `inf`/`nan`", "Đo lường, khoa học, ML"],
        why: "`JSON.parse` đọc mọi số thành binary64, nên `MAX_SAFE_INTEGER` = 2⁵³ − 1 = 9007199254740991 (https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Number/MAX_SAFE_INTEGER). Trên đó hai số liên tiếp có thể bằng nhau.",
      },
      {
        cells: ["Decimal (`decimal`, `NUMERIC`, `BigDecimal`)", "Chữ số cơ số 10 + mũ", "Chậm hơn; vẫn làm tròn khi chia", "Tiền, thuế, tỉ giá"],
        why: "Decimal lưu chữ số cơ số 10 nên `0.1 + 0.1 + 0.1 - 0.3` bằng đúng 0 (https://docs.python.org/3/library/decimal.html). Chia vẫn phải làm tròn, và chậm hơn float. PostgreSQL khuyên `numeric` cho tiền (https://www.postgresql.org/docs/current/datatype-numeric.html).",
      },
    ],
  },
  points: [
    {
      t: "**Two's complement**: `-x` lưu bằng `~x + 1`, bit cao là bit dấu. `int32` có một số âm nhiều hơn số dương.",
      why: "Nên `Math.abs(Integer.MIN_VALUE)` trả về chính số âm đó; muốn báo lỗi dùng `Math.absExact` (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Math.html).",
    },
    {
      t: "**Bắt tràn thay vì quay vòng.** Java `Math.addExact`, `multiplyExact` ném `ArithmeticException`; C phải kiểm **trước** phép tính.",
      why: "Bộ đếm và id tràn sau nhiều năm, test không bắt được. Chọn `BIGINT`/`long` ngay từ đầu rẻ hơn migrate.",
    },
    {
      t: "**Id 64 bit gửi cho JavaScript dạng chuỗi.** Id trên 2⁵³ bị `JSON.parse` làm tròn thành id khác, không báo lỗi.",
      why: "Cơ chế là giới hạn `MAX_SAFE_INTEGER` ở bảng trên: JavaScript `Number` chỉ giữ đúng số nguyên tới 2⁵³ − 1. Cách sinh id 64 bit ở topic Distributed ID Generation.",
    },
    {
      t: "**So float bằng `math.isclose`, không bằng `==`.** Làm tròn trước cũng không cứu được.",
      why: "Sai số tuyệt đối tăng theo độ lớn, nên ngưỡng cố định `1e-9` sai với số rất lớn hay rất nhỏ. Thêm `abs_tol` khi so với 0.",
    },
    {
      t: "**Làm tròn có chủ đích.** Tiền dùng `quantize` với `rounding` tường minh.",
      why: "`round(2.5)` = 2 (half to even), `round(2.675, 2)` = `2.67`. Decimal mặc định `ROUND_HALF_EVEN`, 28 chữ số. Quy tắc hoá đơn, thuế do nghiệp vụ quyết định, có thể là half-up.",
    },
    {
      t: "**Chữ số lẻ theo tiền tệ** — mỗi đồng tiền có đơn vị nhỏ nhất riêng, nên không nhân 100 cố định.",
      why: "USD 2, JPY 0, VND 0, BHD 3 chữ số lẻ (https://www.six-group.com/dam/download/financial-information/data-center/iso-currrency/lists/list-one.xml). Lưu kèm mã tiền tệ và tra số chữ số lẻ theo mã.",
    },
    {
      t: "**`nan`, `inf`, `-0.0` có thật** — kiểm `math.isfinite` ở biên nhận dữ liệu.",
      why: "`nan == nan` là `False`, `1e308 * 10` là `inf`, `0.0 == -0.0` là `True`. `nan` làm hỏng sort và `max()`.",
    },
  ],
  sections: [
    {
      title: "Ví dụ: float, Decimal và integer trong Python",
      code: {
        lang: "python",
        lines: [
          "import math",
          "from decimal import Decimal, ROUND_HALF_UP",
          "",
          ["print(0.1 + 0.2, 0.1 + 0.2 == 0.3)", "→ 0.30000000000000004 False"],
          ["print(math.isclose(0.1 + 0.2, 0.3))", "→ True: so bằng sai số tương đối."],
          ["print(int(19.99 * 100))", "→ 1998: 19.99 lưu hơi nhỏ hơn, `int()` cắt phần lẻ."],
          "",
          ["print(Decimal(0.1))", "→ 0.1000000000000000055511151231257827021181583404541015625: từ float mang nguyên lỗi float."],
          ["print(Decimal(\"0.1\") + Decimal(\"0.2\"))", "→ 0.3: tạo từ chuỗi thì đúng."],
          "price = Decimal(\"2.675\")",
          ["print(price.quantize(Decimal(\"0.01\")))", "→ 2.68 (mặc định `ROUND_HALF_EVEN`)."],
          ["print(price.quantize(Decimal(\"0.01\"), rounding=ROUND_HALF_UP))", "→ 2.68; khác ở ca 2.665 (half-even 2.66, half-up 2.67)."],
          ["print(round(2.675, 2), round(2.5))", "→ 2.67 2: float lưu 2.675 hơi nhỏ hơn; half-to-even."],
          "",
          ["print(2**63, float(2**53) == float(2**53 + 1))", "→ 9223372036854775808 True: `int` không tràn; float mất chính xác trên 2⁵³."],
          ["print(float(\"nan\") == float(\"nan\"), 1e308 * 10)", "→ False inf"],
        ],
      },
    },
  ],
  diagrams: [
    {
      src: "content/svg/hw-numbers-float-ieee754.svg",
      caption: "Một double có 1 bit dấu, 11 bit mũ, 52 bit phần lẻ, nên 0.1 chỉ được lưu gần đúng và số nguyên trên 2⁵³ mất chính xác.",
      source: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Number",
    },
  ],
  tips: [
    { t: "Hỏi lưu tiền: trả lời Decimal hoặc integer đơn vị nhỏ nhất, **kèm mã tiền tệ**.", why: "`NUMERIC` là kiểu Decimal của SQL. Nói rõ chỗ làm tròn và quy tắc làm tròn, vì đó là chỗ đối soát hay lệch." },
    "Nói id hay bộ đếm thì nêu lúc tràn: `int32` tự tăng 1 000 id/giây hết dải dương sau khoảng 25 ngày.",
  ],
  cards: [
    ["Vì sao 0.1 + 0.2 != 0.3 với float?", "Float lưu phân số nhị phân 53 bit, không biểu diễn đúng 0.1, 0.2, 0.3."],
    ["`Decimal(0.1)` khác `Decimal(\"0.1\")` thế nào?", "Từ float mang nguyên lỗi nhị phân; từ chuỗi đúng 0.1. Luôn tạo từ chuỗi hoặc integer."],
    ["Vì sao id 64 bit gửi cho JavaScript nên là chuỗi?", "JS đọc số JSON thành double, trên 2⁵³ − 1 id bị đổi im lặng."],
  ],
});
