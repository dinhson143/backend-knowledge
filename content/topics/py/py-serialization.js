// Khối code (D13) đã chạy bằng `python -I -X utf8` trên CPython 3.14.6 (Windows), chỉ dùng stdlib.
// orjson và msgspec chỉ nói ở mức khái niệm theo README chính thức, không có trong khối code.
// Ranh giới: deserialization trong danh sách lỗ hổng web ở sec-web-attacks và code-secure-coding.
BK.topic({
  id: "py-serialization",
  track: "py",
  section: "py-backend",
  title: "Serialization: json, orjson & pickle",
  goal: "Chuyển object Python thành JSON không mất kiểu, và biết khi nào pickle an toàn để dùng",
  needs: ["py-str-bytes", "py-dataclasses"],
  tldr: {
    t: "`json` chỉ biết dict, list, str, số, bool, None; kiểu khác cần `default=` và mất kiểu khi đọc lại. **`pickle.loads` chạy được code tuỳ ý**: chỉ dùng cho dữ liệu bạn tự tạo.",
    why: "Bảng chuyển đổi của `json` chỉ có các kiểu nền; kiểu khác ném `TypeError` nếu không có `default` (https://docs.python.org/3/library/json.html). Docs `pickle` cảnh báo dữ liệu pickle độc có thể chạy code tuỳ ý khi unpickle (https://docs.python.org/3/library/pickle.html).",
  },
  story: {
    problem: "Cache Redis lưu object bằng pickle; ai ghi được vào Redis là chạy được code trên mọi worker đọc cache.",
    idea: "Dữ liệu qua mạng hay qua kho dùng chung thì dùng JSON có schema; pickle chỉ để trong process tin cậy.",
    tradeoff: "JSON phải tự chuyển datetime, Decimal, set và validate lại khi đọc; pickle tiện nhưng gắn chặt với code Python.",
  },
  diagrams: [
    {
      src: "content/svg/py-serialization-pickle-rce.svg",
      caption: "json làm mất kiểu khi round trip; pickle.loads trên cache dùng chung gọi callable của payload nên chạy code trong worker.",
      source: "https://docs.python.org/3/library/pickle.html",
    },
  ],
  table: {
    head: ["Công cụ", "Output", "Mạnh ở", "Chú ý"],
    rows: [
      {
        cells: ["`json` (stdlib)", "`str`", "Không cần cài, đọc được ở mọi ngôn ngữ.", "Không tự xử lý datetime, Decimal, dataclass."],
        why: "`dumps` luôn trả `str`; `loads` nhận cả `bytes` mã hoá UTF-8, UTF-16 hoặc UTF-32 từ 3.6 (https://docs.python.org/3/library/json.html).",
      },
      {
        cells: ["orjson", "`bytes` UTF-8", "Tự serialize dataclass, datetime, UUID; numpy cần bật cờ.", "`NaN` và `Infinity` thành `null`; thụt lề chỉ 2 khoảng trắng."],
        why: "README: `dumps` trả `bytes`, datetime theo RFC 3339, numpy cần `OPT_SERIALIZE_NUMPY`, key không phải `str` cần `OPT_NON_STR_KEYS` (https://github.com/ijl/orjson). Đổi từ `json` sang thì mọi chỗ ghi `str` phải đổi sang `bytes`.",
      },
      {
        cells: ["msgspec", "`bytes`", "Decode kèm kiểu đích, validate ngay khi parse.", "Định nghĩa schema bằng `msgspec.Struct`."],
        why: "README: `msgspec.json.decode(msg, type=User)` trả `User` hoặc ném `ValidationError` có đường dẫn như `$.groups[0]`; hỗ trợ JSON, MessagePack, YAML, TOML (https://github.com/jcrist/msgspec).",
      },
      {
        cells: ["`pickle` (stdlib)", "`bytes`", "Gần như mọi object Python, kể cả class tự viết.", "Chỉ Python đọc được; không an toàn với dữ liệu ngoài."],
        why: "Docs so với JSON: pickle là định dạng nhị phân, không đọc được bằng mắt, chỉ dùng trong Python; JSON mặc định không biểu diễn class tự viết (https://docs.python.org/3/library/pickle.html). Protocol 5 có từ 3.8 và thành mặc định từ 3.14.",
      },
    ],
  },
  sections: [
    {
      title: "pickle trên cache dùng chung thành chạy code",
      intro: "Ba bước theo các số trên sơ đồ; thiếu bước nào thì không có lỗ hổng, nhưng cả ba đều xảy ra rất bình thường.",
      flow: true,
      points: [
        {
          t: "**Payload vào kho dùng chung** — ai ghi được vào Redis, S3 hay queue là đặt được bytes pickle tuỳ ý.",
          why: "Kho nội bộ vẫn có nhiều đường ghi vào; docs `pickle` cảnh báo dữ liệu pickle độc chạy được code tuỳ ý khi unpickle (https://docs.python.org/3/library/pickle.html).",
        },
        {
          t: "**Worker gọi `pickle.loads`** — như mọi lần đọc cache.",
          why: "Unpickle không có bước kiểm kiểu hay schema nào trước khi dựng object.",
        },
        {
          t: "**Unpickle gọi callable của payload** — `__reduce__` trả `(os.system, (\"...\",))`, lệnh chạy với quyền của worker.",
          why: "`__reduce__` trả một callable và tham số; unpickle gọi callable đó để dựng object (https://docs.python.org/3/library/pickle.html). Sửa: lưu JSON rồi validate schema, hoặc ký bằng `hmac` và kiểm chữ ký trước khi `loads`.",
        },
      ],
    },
    {
      title: "JSON không giữ nguyên kiểu Python",
      table: {
        head: ["Python", "Sau `loads(dumps(x))`", "Cách giữ"],
        rows: [
          {
            cells: ["`{1: \"a\"}`", "`{\"1\": \"a\"}`: key thành `str`.", "Đổi key về `int` khi đọc, hoặc dùng list cặp."],
            why: "Key JSON luôn là chuỗi nên `loads(dumps(x)) != x` khi `x` có key không phải `str` (https://docs.python.org/3/library/json.html).",
          },
          ["`(1, 2)`, `set`", "`[1, 2]`; `set` ném `TypeError`.", "Validate lại bằng schema khi đọc."],
          ["`datetime`", "`TypeError` nếu không có `default`.", "Ghi ISO 8601 có múi giờ: `dt.isoformat()`."],
          {
            cells: ["`Decimal`, `float` tiền", "`float` có sai số nhị phân.", "Ghi chuỗi; đọc bằng `parse_float=Decimal`."],
            why: "`parse_float` nhận chuỗi của mỗi số thực, mặc định là `float(num_str)`; truyền `Decimal` để giữ đủ chữ số (https://docs.python.org/3/library/json.html).",
          },
          {
            cells: ["`float(\"nan\")`", "Ghi `NaN`, không phải JSON hợp lệ.", "`allow_nan=False` để ném `ValueError`."],
            why: "Mặc định `allow_nan=True` ghi `NaN`, `Infinity` kiểu JavaScript; parser chặt ở ngôn ngữ khác sẽ từ chối (https://docs.python.org/3/library/json.html).",
          },
          {
            cells: ["Số nguyên lớn", "Python giữ đúng; client JavaScript có thể làm tròn.", "Gửi id lớn dạng chuỗi."],
            why: "RFC 8259 chỉ bảo đảm số nguyên trong khoảng ±(2^53 − 1) trao đổi được giữa các bên (https://www.rfc-editor.org/rfc/rfc8259#section-6). Đo trên 3.14.6: `json` stdlib đọc ghi đúng số nguyên 71 bit.",
          },
        ],
      },
    },
    {
      title: "Ví dụ: default, parse_float và pickle chạy code lúc loads",
      code: {
        lang: "python",
        lines: [
          "import hashlib, hmac, json, pickle",
          "from datetime import datetime, timezone",
          "from decimal import Decimal",
          "",
          ["print(json.loads(json.dumps({1: (1, 2)})))", "→ `{'1': [1, 2]}`: key thành chuỗi, tuple thành list."],
          "",
          "def enc(o):",
          "    if isinstance(o, datetime):",
          "        return o.isoformat()",
          "    if isinstance(o, Decimal):",
          "        return str(o)",
          ["    raise TypeError(f\"không serialize được {type(o).__name__}\")", "Không ném thì `default` trả `None` và ghi `null` ngầm."],
          "",
          "at = datetime(2026, 12, 4, tzinfo=timezone.utc)",
          ["print(json.dumps({\"at\": at, \"x\": Decimal(\"0.10\")}, default=enc))", "→ `{\"at\": \"2026-12-04T00:00:00+00:00\", \"x\": \"0.10\"}`."],
          ["print(json.loads('{\"price\": 0.1}', parse_float=Decimal))", "→ `{'price': Decimal('0.1')}`."],
          ["print(json.loads('{\"x\": 1, \"x\": 2}'))", "→ `{'x': 2}`: key trùng lấy giá trị cuối, không báo lỗi."],
          ["print(json.dumps({\"name\": \"Việt\"}, ensure_ascii=False))", "→ `{\"name\": \"Việt\"}`; mặc định ghi `\\u1ec7`."],
          ["print(json.dumps({\"a\": [1, 2]}, separators=(\",\", \":\")))", "→ `{\"a\":[1,2]}`: bỏ khoảng trắng."],
          "",
          "class Boom:",
          "    def __reduce__(self):",
          ["        return (print, (\"code chạy lúc loads\",))", "Kẻ tấn công thay `print` bằng `os.system`."],
          "",
          "data = pickle.dumps(Boom())",
          ["pickle.loads(data)", "→ `code chạy lúc loads`: không cần class `Boom` ở bên đọc."],
          "",
          "KEY = b\"secret-key\"",
          "sig = hmac.new(KEY, data, hashlib.sha256).digest()",
          ["ok = hmac.compare_digest(sig, hmac.new(KEY, data, hashlib.sha256).digest())", "Kiểm chữ ký trước khi `loads`, so sánh thời gian hằng."],
          ["print(ok)", "→ `True`."],
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**`pickle.loads` dữ liệu từ ngoài** là lỗ hổng chạy code từ xa, kể cả khi đọc từ cache hay queue nội bộ.",
          why: "`__reduce__` trả một callable và tham số; unpickle gọi callable đó để dựng object (https://docs.python.org/3/library/pickle.html). Ai ghi được vào Redis, S3 hay queue là đưa được payload vào. Cần pickle thì ký bằng `hmac` và kiểm trước khi `loads`.",
        },
        {
          t: "**Chỗ hợp với `pickle`** là dữ liệu tin cậy trong cùng codebase: `multiprocessing`, cache cục bộ, checkpoint ngắn hạn.",
          why: "`multiprocessing` pickle mọi object gửi giữa process (https://docs.python.org/3/library/multiprocessing.html). Class được pickle theo tên đầy đủ, không theo giá trị, nên đổi tên hay chuyển module là file cũ không đọc được (https://docs.python.org/3/library/pickle.html).",
        },
        {
          t: "**JSON từ ngoài vẫn phải giới hạn kích thước** và validate schema sau khi parse.",
          why: "Docs `json`: chuỗi JSON độc có thể làm decoder tốn nhiều CPU và bộ nhớ, nên giới hạn kích thước dữ liệu (https://docs.python.org/3/library/json.html). `loads` chỉ trả dict, không kiểm field; validate bằng Pydantic hoặc msgspec. Xem dataclass, NamedTuple & Pydantic.",
        },
        {
          t: "**`default=str` cho mọi kiểu** là cách nhanh nhưng che lỗi: object lạ thành chuỗi `repr` mà không ai thấy.",
          why: "`default` được gọi cho mọi object không serialize được; trả `str(o)` thì không bao giờ ném `TypeError` (https://docs.python.org/3/library/json.html). Liệt kê từng kiểu và ném `TypeError` cho kiểu còn lại như ví dụ trên.",
        },
      ],
    },
  ],
  tips: [
    "Bị hỏi \"lưu object vào Redis thế nào\": chọn JSON có schema và nói rõ vì sao không pickle.",
    "Đổi sang orjson để tăng tốc thì kiểm mọi chỗ đang ghi `str`, vì output là `bytes`.",
  ],
  cards: [
    [
      "Vì sao `json.loads(json.dumps({1: \"a\"}))` không bằng dict ban đầu?",
      "Key JSON luôn là chuỗi, nên key `1` thành `\"1\"` khi ghi và không tự đổi lại khi đọc.",
    ],
    [
      "`pickle.loads` dữ liệu không tin cậy nguy hiểm thế nào?",
      "Payload đặt `__reduce__` trả callable tuỳ ý như `os.system`; unpickle gọi nó, nên kẻ tấn công chạy được code.",
    ],
    [
      "Đọc giá tiền từ JSON mà không mất chữ số thế nào?",
      "Gửi giá dạng chuỗi, hoặc `json.loads(s, parse_float=Decimal)` để mọi số thực thành `Decimal`.",
    ],
  ],
});
