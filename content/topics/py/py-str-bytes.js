// Khối code (D13) đã chạy bằng `python -I` trên CPython 3.14.6 (Windows). Kết quả in bằng `ascii()` để chạy được cả khi
// stdout là pipe dùng code page ANSI. Code point, UTF-8, normalization nói chung: xem bài Unicode & UTF-8 (hw-text-encoding).
BK.topic({
  id: "py-str-bytes",
  track: "py",
  section: "py-core",
  title: "str, bytes & Encoding Errors",
  goal: "Đọc ghi text qua file và socket đúng encoding, xử lý được `UnicodeDecodeError`",
  needs: ["hw-text-encoding", "py-builtin-types-complexity"],
  tldr: {
    t: "`str` là dãy **code point**, `bytes` là dãy byte 0–255; Python **không tự đổi** giữa hai kiểu. Decode ở biên vào, encode ở biên ra, và luôn ghi `encoding=`.",
    why: "`str + bytes` ném `TypeError` vì không có encode hay decode ngầm (https://docs.python.org/3/howto/unicode.html). Docs khuyên chỉ dùng `str` bên trong, decode input sớm nhất và encode output muộn nhất.",
  },
  story: {
    problem: "Script đọc CSV chạy tốt trên Linux nhưng trên Windows ném `UnicodeDecodeError` hoặc ra chữ lỗi.",
    idea: "Ghi rõ `open(path, encoding=\"utf-8\")` ở mọi chỗ đọc ghi text, không dựa vào encoding mặc định của máy.",
    tradeoff: "Phải biết thật encoding của nguồn; đoán sai thì vẫn lỗi, chỉ là lỗi lộ sớm và giống nhau trên mọi máy.",
  },
  diagrams: [
    {
      src: "content/svg/py-str-bytes-boundary.svg",
      caption: "Decode ở biên vào, chỉ dùng str bên trong, encode ở biên ra; ví dụ \"Việt\" là 6 byte bị recv cắt giữa chữ ệ: decode() từng chunk ném UnicodeDecodeError, incremental decoder giữ byte dở dang chờ chunk sau.",
      source: "https://docs.python.org/3/howto/unicode.html",
    },
  ],
  table: {
    head: ["Kiểu", "Phần tử", "Ví dụ", "Thường đến từ"],
    rows: [
      ["`str`", "Code point; `s[0]` là `str` dài 1.", "`len(\"Việt\")` là 4.", "`open()` chế độ text, JSON đã parse."],
      {
        cells: ["`bytes`", "Số nguyên 0–255; `b[0]` là `int`.", "`len(\"Việt\".encode())` là 6.", "`socket.recv`, `open(..., \"rb\")`, body HTTP thô."],
        why: "`bytes` là dãy byte bất biến; `b[0]` trả `int` còn `b[0:1]` trả `bytes` dài 1 (https://docs.python.org/3/library/stdtypes.html#bytes-objects).",
      },
    ],
  },
  sections: [
    {
      title: "Text đi qua hai biên",
      intro: "Bốn bước theo đúng số trong hình; ví dụ `\"Việt\".encode()` là `56 69 E1 BB 87 74`.",
      flow: true,
      points: [
        {
          t: "**Byte đến theo chunk tuỳ ý** — một chunk có thể cắt giữa ký tự nhiều byte.",
          why: "`recv(bufsize)` chỉ giới hạn số byte tối đa mỗi lần, không biết ranh giới ký tự (https://docs.python.org/3/library/socket.html#socket.socket.recv). Chữ `ệ` chiếm 3 byte nên chunk `56 69 E1` dừng giữa nó.",
        },
        {
          t: "**Decode ở biên vào** bằng incremental decoder, ghi rõ encoding.",
          why: "`chunks[0].decode()` ném `unexpected end of data` vì byte `E1` chưa đủ. Incremental decoder trả `'Vi'` và giữ `E1` chờ chunk sau, nên ghép lại vẫn ra `'Việt'` (https://docs.python.org/3/library/codecs.html).",
        },
        {
          t: "**Bên trong chỉ dùng `str`** — `len`, slice, so sánh tính theo code point.",
          why: "`str + bytes` ném `TypeError` vì Python không encode hay decode ngầm; trộn hai kiểu ở giữa app là chỗ lỗi lộ ra muộn (https://docs.python.org/3/howto/unicode.html).",
        },
        {
          t: "**Encode ở biên ra** với `encoding=` ghi rõ.",
          why: "Trước 3.15, `open()` không ghi encoding thì dùng encoding của locale, như `cp1252` trên Windows. Ghi rõ thì file ra giống nhau trên mọi máy (https://docs.python.org/3/whatsnew/3.15.html).",
        },
      ],
    },
    {
      title: "Encoding mặc định khi không ghi encoding=",
      table: {
        head: ["Chỗ dùng", "Trước 3.15", "Từ 3.15"],
        rows: [
          {
            cells: ["`str.encode()`, `bytes.decode()`", "UTF-8, `errors=\"strict\"`.", "Không đổi."],
            why: "Hai method này luôn mặc định `'utf-8'` và `'strict'`, không phụ thuộc máy (https://docs.python.org/3/library/stdtypes.html).",
          },
          {
            cells: ["`open()` chế độ text", "Encoding của locale, lấy bằng `locale.getencoding()`.", "UTF-8."],
            why: "PEP 686 bật UTF-8 Mode mặc định từ 3.15; tắt lại bằng `PYTHONUTF8=0` hoặc `-X utf8=0` (https://docs.python.org/3/whatsnew/3.15.html). Trên Windows đó là ANSI code page; máy viết bài trả `cp1252`.",
          },
          {
            cells: ["stdout ghi ra pipe hoặc file trên Windows", "ANSI code page; `print` chữ Việt có thể ném `UnicodeEncodeError`.", "UTF-8."],
            why: "Console Windows dùng UTF-8, còn pipe và file dùng ANSI code page (https://docs.python.org/3/library/sys.html#sys.stdout). PEP 686 đưa cả stdio và pipe về UTF-8 (https://peps.python.org/pep-0686/).",
          },
        ],
      },
    },
    {
      title: "Error handler",
      intro: "Tham số `errors` quyết định làm gì khi gặp byte không decode được hoặc ký tự không encode được.",
      table: {
        head: ["`errors`", "Khi decode", "Dùng khi"],
        rows: [
          ["`strict`", "Ném `UnicodeDecodeError`; đây là mặc định.", "Dữ liệu phải đúng, lỗi nên dừng sớm."],
          ["`replace`", "Byte hỏng thành U+FFFD; khi encode thành `?`.", "Hiển thị cho người đọc, chấp nhận mất ký tự."],
          { cells: ["`ignore`", "Bỏ byte hỏng, không báo gì.", "Hiếm khi đúng: dữ liệu mất im lặng."], why: "Handler này bỏ dữ liệu hỏng mà không có dấu vết nào (https://docs.python.org/3/library/codecs.html#error-handlers)." },
          ["`backslashreplace`", "Byte hỏng thành `\\xhh`.", "Ghi log, cần thấy byte gốc."],
          {
            cells: ["`surrogateescape`", "Byte hỏng thành code point U+DC80–U+DCFF.", "Đọc rồi ghi lại file không rõ encoding mà giữ nguyên byte."],
            why: "Encode lại bằng `surrogateescape` trả đúng byte gốc (PEP 383). Docs Unicode HOWTO dùng nó cho file ASCII-compatible không rõ encoding (https://docs.python.org/3/howto/unicode.html).",
          },
        ],
      },
    },
    {
      title: "Ví dụ: lỗi hay gặp và cách sửa",
      code: {
        lang: "python",
        lines: [
          "import codecs",
          "import os",
          "import tempfile",
          "",
          "data = \"Việt\".encode()",
          ["print(data, len(data), data[0])", "→ `b'Vi\\xe1\\xbb\\x87t' 6 86`."],
          "try:",
          "    \"id=\" + data",
          "except TypeError as e:",
          ["    print(e)", "→ `can only concatenate str (not \"bytes\") to str`."],
          ["print(f\"user={data}\")", "→ `user=b'Vi\\xe1\\xbb\\x87t'`: f-string gọi `str(bytes)`, không decode."],
          "",
          ["chunks = [data[:3], data[3:]]", "Giả lập hai lần `recv`: chunk đầu cắt giữa chữ `ệ` (3 byte)."],
          "try:",
          "    chunks[0].decode()",
          "except UnicodeDecodeError as e:",
          ["    print(e.reason, e.start, e.end)", "→ `unexpected end of data 2 3`."],
          "dec = codecs.getincrementaldecoder(\"utf-8\")()",
          ["text = \"\".join(dec.decode(c) for c in chunks) + dec.decode(b\"\", final=True)", "Decoder giữ byte dở dang chờ chunk sau."],
          ["print(ascii(text))", "→ `'Vi\\u1ec7t'`."],
          "",
          ["print(ascii(b\"\\xff\".decode(errors=\"replace\")))", "→ `'\\ufffd'`."],
          "raw = b\"\\xff\".decode(errors=\"surrogateescape\")",
          ["print(ascii(raw), raw.encode(errors=\"surrogateescape\"))", "→ `'\\udcff' b'\\xff'`: ghi lại đúng byte gốc."],
          "",
          "path = os.path.join(tempfile.mkdtemp(), \"a.csv\")",
          "with open(path, \"w\", encoding=\"utf-8-sig\") as f:",
          ["    f.write(\"name\\n\")", "Ghi BOM `EF BB BF` ở đầu file."],
          "with open(path, encoding=\"utf-8\") as f:",
          ["    print(ascii(f.readline()))", "→ `'\\ufeffname\\n'`: cột đầu thành `\\ufeffname`."],
          "with open(path, encoding=\"utf-8-sig\") as f:",
          ["    print(ascii(f.readline()))", "→ `'name\\n'`."],
        ],
      },
    },
  ],
  points: [
    {
      t: "**Socket và stream trả byte theo chunk tuỳ ý**, có thể cắt giữa một ký tự nhiều byte.",
      why: "`recv(bufsize)` chỉ giới hạn số byte tối đa mỗi lần (https://docs.python.org/3/library/socket.html#socket.socket.recv). Decode từng chunk sẽ ném `unexpected end of data`; dùng `codecs.getincrementaldecoder`, decode sau khi đã tách xong message, hoặc `makefile(encoding=...)`. Tách message theo độ dài: xem bytes, struct & memoryview.",
    },
    {
      t: "**`str(bytes)` không decode** — f-string, log và URL ghép từ `bytes` ra chuỗi dạng `b'...'`.",
      why: "Không truyền `encoding` thì `str()` trả biểu diễn của object, như `str(b'Zoot!')` ra `\"b'Zoot!'\"` (https://docs.python.org/3/library/stdtypes.html#str). `python -b` từng phát `BytesWarning` ở chỗ này, nhưng bị deprecate từ 3.15 và thành no-op ở 3.17; docs khuyên dùng type checker (https://docs.python.org/3/using/cmdline.html#cmdoption-b).",
    },
    {
      t: "**Tìm chỗ dựa vào encoding mặc định** bằng `-X warn_default_encoding`; Python phát `EncodingWarning` ở mỗi lần dùng.",
      why: "Tuỳ chọn có từ 3.10 theo PEP 597; cũng bật được bằng biến `PYTHONWARNDEFAULTENCODING` (https://docs.python.org/3/library/io.html#opt-in-encodingwarning). Muốn dùng encoding của locale có chủ đích thì ghi `encoding=\"locale\"`.",
    },
    {
      t: "**File có BOM** đọc bằng `utf-8` để lại `\\ufeff` ở đầu; đọc bằng `utf-8-sig` để bỏ nó.",
      why: "`utf-8-sig` bỏ ba byte `EF BB BF` nếu có ở đầu khi decode, và ghi chúng khi encode (https://docs.python.org/3/library/codecs.html#module-encodings.utf_8_sig). BOM sót làm tên cột đầu của CSV không khớp khi tra key.",
    },
    {
      t: "**So sánh chuỗi từ người dùng** bằng `unicodedata.normalize(\"NFC\", s).casefold()`, không chỉ `lower()`.",
      why: "`casefold` mạnh hơn `lower`: `'ß'.casefold()` ra `'ss'` (https://docs.python.org/3/library/stdtypes.html#str.casefold). Vì sao cần NFC: xem Unicode & UTF-8.",
    },
  ],
  tips: [
    "Gặp `UnicodeDecodeError`, hỏi trước: dữ liệu thật dùng encoding gì? Đổi sang `errors=\"ignore\"` chỉ giấu lỗi.",
  ],
  cards: [
    ["`open(path)` không ghi `encoding` trên Windows dùng encoding gì?", "Trước 3.15 là encoding của locale (ANSI code page, như cp1252); từ 3.15 là UTF-8 theo PEP 686."],
    ["Vì sao decode từng chunk `recv` có thể lỗi?", "Chunk có thể cắt giữa ký tự nhiều byte; dùng incremental decoder hoặc decode sau khi ghép đủ message."],
    ["Đọc rồi ghi lại file không rõ encoding mà giữ nguyên byte?", "`errors=\"surrogateescape\"` cả khi đọc và khi ghi."],
  ],
});
