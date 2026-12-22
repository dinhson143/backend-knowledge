BK.topic({
  id: "hw-text-encoding",
  track: "cs",
  section: "cs-arch",
  title: "Unicode & UTF-8",
  goal: "Phân biệt code point, byte và ký tự; tránh lỗi độ dài và mojibake",
  tldr: {
    t: "**Code point** là số của ký tự (0 tới 0x10FFFF). **UTF-8** mã hoá nó thành 1 đến 4 byte. Số ký tự, code point và byte thường khác nhau.",
    why: "Chữ Việt có dấu chiếm 2 đến 3 byte UTF-8, và một chữ nhìn thấy có thể gồm nhiều code point.",
  },
  story: {
    problem: "Tên \"Việt\" lưu vào DB hiện thành \"Viá»‡t\", hoặc bị cắt nửa chừng ở giới hạn byte.",
    idea: "Decode byte thành chuỗi ngay khi vào, xử lý bằng chuỗi, encode lại khi ra; luôn ghi rõ encoding.",
    tradeoff: "Phải normalize và đếm đúng đơn vị ở mọi chỗ so sánh, cắt, giới hạn độ dài.",
  },
  diagrams: [
    {
      src: "content/svg/hw-text-encoding-viet-bytes.svg",
      caption: "\"Việt\" có 4 code point nhưng 6 byte UTF-8, và ba byte của `ệ` đọc bằng cp1252 thành ba ký tự lạ.",
      source: "https://www.rfc-editor.org/rfc/rfc3629",
    },
  ],
  table: {
    head: ["Code point", "Số byte UTF-8", "Ví dụ"],
    rows: [
      {
        cells: ["U+0000 tới U+007F", "1", "Chữ ASCII"],
        why: "Chuỗi ASCII thuần cũng là UTF-8 hợp lệ, và byte ASCII không xuất hiện bên trong ký tự khác (https://www.rfc-editor.org/rfc/rfc3629).",
      },
      ["U+0080 tới U+07FF", "2", "`é`, `ơ`, `đ`"],
      ["U+0800 tới U+FFFF", "3", "`ệ`, chữ Hán"],
      ["U+10000 tới U+10FFFF", "4", "Phần lớn emoji"],
    ],
  },
  points: [
    {
      t: "**Normalization**: `é` là U+00E9 hoặc `e` + U+0301; hai chuỗi nhìn giống nhau nhưng `==` ra `False`.",
      why: "Dấu kết hợp U+0301 là code point riêng. So sánh, tìm kiếm, unique key phải normalize trước, thường về NFC (https://docs.python.org/3/howto/unicode.html).",
    },
    {
      t: "**Grapheme cluster** là ký tự người dùng nhìn thấy (https://www.unicode.org/reports/tr29/). Emoji gia đình là một grapheme nhưng nhiều code point.",
      why: "Cắt chuỗi theo code point có thể tách đôi một emoji hoặc bỏ mất dấu.",
    },
    "Độ dài tuỳ ngôn ngữ: Python `len` đếm code point; JavaScript `length` đếm **UTF-16 code unit**, emoji ra 2 (https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String/length).",
    "PostgreSQL `varchar(n)` giới hạn **n ký tự, không phải byte** (https://www.postgresql.org/docs/current/datatype-character.html).",
    {
      t: "MySQL `utf8` là alias của **utf8mb3**, tối đa 3 byte, không lưu được emoji. Dùng **utf8mb4** (https://dev.mysql.com/doc/refman/8.4/en/charset-unicode-utf8mb3.html).",
      why: "Ký tự 4 byte nằm ngoài BMP, nên utf8mb3 không chứa được.",
    },
    {
      t: "**Từ chối byte UTF-8 không hợp lệ** trước khi kiểm bảo mật: chuỗi dài thừa như `C0 AE` không được hiểu thành dấu `.`.",
      why: "RFC 3629 kể lỗi thật: bộ lọc chặn `/../` dạng chuẩn nhưng decoder lỏng lẻo nhận `2F C0 AE 2E 2F` là cùng đường dẫn đó. Decode chặt rồi mới kiểm, đừng kiểm trên byte (https://www.rfc-editor.org/rfc/rfc3629#section-10).",
    },
  ],
  sections: [
    {
      title: "Từ chữ ra byte rồi về chữ",
      flow: true,
      points: [
        {
          t: "**Chuỗi là dãy code point**: \"Việt\" là 4 code point, `ệ` là U+1EC7.",
          why: "Code point là số của ký tự, chưa phải byte. Python `len` đếm code point nên ra 4.",
        },
        {
          t: "**Encode UTF-8 khi ghi ra**: ASCII 1 byte, `ệ` 3 byte, tổng 6 byte.",
          why: "U+1EC7 nằm trong khoảng U+0800 tới U+FFFF nên cần 3 byte (https://www.rfc-editor.org/rfc/rfc3629). Giới hạn tính theo byte, như kích thước header hay buffer, sẽ thấy 6 chứ không phải 4.",
        },
        {
          t: "**Decode bằng UTF-8**: ba byte `E1 BB 87` ghép lại đúng thành `ệ`.",
          why: "Byte đầu của ký tự nhiều byte báo cần bao nhiêu byte tiếp theo, nên bên đọc biết ranh giới từng ký tự.",
        },
        {
          t: "**Decode nhầm bằng cp1252**: mỗi byte thành một ký tự, ra \"Viá»‡t\".",
          why: "Byte không mang tên encoding; cp1252 gán ký tự cho cả ba byte nên không báo lỗi. Vì vậy phải ghi rõ encoding ở mọi chỗ đọc ghi.",
        },
      ],
    },
    {
      title: "Ví dụ: đếm và chuẩn hoá trong Python",
      code: {
        lang: "python",
        lines: [
          "import unicodedata",
          "",
          "a = \"\\u00e9\"",
          ["b = \"e\\u0301\"", "`e` + dấu sắc kết hợp, nhìn giống `a`."],
          ["print(len(a), len(b), a == b)", "1 2 False"],
          ["print(unicodedata.normalize(\"NFC\", b) == a)", "True"],
          "data = \"Việt\".encode(\"utf-8\")",
          ["print(len(\"Việt\"), len(data))", "4 6: 4 code point, 6 byte."],
          ["print(data.decode(\"cp1252\"))", "Viá»‡t: mojibake."],
          ["print(b\"\\xe1\".decode(\"utf-8\", \"replace\"))", "Byte hỏng thành U+FFFD thay vì exception."],
        ],
      },
    },
  ],
  tips: [
    "Nhắc nguyên tắc: decode sớm ở đầu vào, encode muộn ở đầu ra, bên trong chỉ dùng chuỗi Unicode.",
  ],
  cards: [
    ["`len(\"é\")` ra 1 hoặc 2, vì sao?", "Dạng NFC là 1 code point; dạng NFD là `e` + dấu kết hợp, 2 code point."],
    ["`varchar(10)` PostgreSQL chứa được mấy chữ Việt?", "10 ký tự, vì giới hạn tính theo ký tự, không theo byte."],
    ["Mojibake sinh ra thế nào?", "Byte UTF-8 bị decode bằng encoding khác như cp1252; không lỗi, chỉ ra chữ sai."],
  ],
});
