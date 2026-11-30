BK.topic({
  id: "code-secure-coding",
  track: "code",
  section: "code-perf",
  title: "Secure Coding căn bản",
  goal: "Chặn injection, lưu mật khẩu đúng cách và giữ secret khỏi code",
  needs: ["code-defensive-validation"],
  tldr: {
    t: "Ba luật: **dữ liệu không bao giờ thành code** (parameterized query), mật khẩu chỉ lưu hash chậm có salt, secret không nằm trong source code.",
    why: "Injection xảy ra khi chuỗi người dùng được ghép vào câu lệnh và được chạy như code. Hash một chiều nên lộ DB vẫn không lộ mật khẩu gốc.",
  },
  story: {
    problem: "Ô tìm kiếm ghép thẳng vào SQL, kẻ tấn công gõ `' OR TRUE; --` và đọc hết bảng.",
    idea: "Truyền giá trị qua placeholder để driver tách dữ liệu khỏi câu lệnh; tên cột lấy từ allowlist.",
    tradeoff: "Query động (lọc, sắp xếp theo cột) phải map qua bảng giá trị cố định, viết dài hơn ghép chuỗi.",
  },
  diagrams: [
    {
      src: "content/svg/code-secure-coding-sql-injection.svg",
      caption: "Ghép chuỗi biến input ' OR TRUE; -- thành điều kiện luôn đúng và comment nên đọc hết bảng, còn placeholder gửi input như một giá trị để so sánh nên trả rỗng.",
      source: "https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html",
    },
  ],
  table: {
    head: ["Lỗ hổng", "Sai", "Đúng"],
    rows: [
      {
        cells: ["SQL injection", "`f\"... WHERE name = '{q}'\"`", "`execute(\"... WHERE name = ?\", (q,))`"],
        why: "OWASP: parameterized query cho dữ liệu, allowlist cho phần không tham số hoá được; tự escape bị phản đối mạnh (https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html).",
      },
      { cells: ["Sắp xếp theo cột người dùng chọn", "`ORDER BY {col} {dir}`", "Map sang tên cột cố định, `ASC`/`DESC`"] },
      { cells: ["Command injection", "`os.system(f\"ping {host}\")`", "`subprocess.run([\"ping\", host])`, không `shell=True`"], why: "`subprocess` không tự gọi shell nên ký tự đặc biệt của shell trong `host` không có tác dụng (https://docs.python.org/3/library/subprocess.html#security-considerations)." },
      {
        cells: ["Deserialization", "`pickle.loads(data_từ_client)`", "JSON, `yaml.safe_load`"],
        why: "OWASP: unpickle có thể chạy code tuỳ ý, không bao giờ unpickle dữ liệu không tin cậy (https://cheatsheetseries.owasp.org/cheatsheets/Deserialization_Cheat_Sheet.html).",
      },
      { cells: ["Token, mã reset", "`random.randint`", "`secrets.token_urlsafe(32)`"], why: "`random` dành cho mô phỏng, không cho bảo mật (https://docs.python.org/3/library/secrets.html)." },
      { cells: ["XSS", "Ghép HTML bằng chuỗi", "Template tự escape theo ngữ cảnh"], why: "OWASP: XSS chặn bằng output encoding theo ngữ cảnh, validate không thay được (https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html)." },
    ],
  },
  points: [
    {
      t: "**Mật khẩu: hash chậm, salt riêng**: OWASP hiện khuyên Argon2id, thiếu thì scrypt; bcrypt chỉ cho hệ thống cũ. Tham số ở `sec-crypto-primitives`.",
      why: "Hash một chiều, mã hoá hai chiều; salt riêng buộc kẻ tấn công bẻ từng hash (https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html). Đọc lại cheat sheet khi chọn tham số.",
    },
    {
      t: "**So sánh token bằng `secrets.compare_digest`**, không dùng `==`.",
      why: "So sánh thời gian hằng giảm rủi ro timing attack: `==` dừng ở byte sai đầu tiên.",
    },
    {
      t: "**Secret ngoài source code**: lấy từ secret manager lúc chạy; quét secret bằng pre-commit hook và CI.",
      why: "OWASP: biến môi trường lộ cho mọi process và có thể vào log, chỉ dùng khi không có cách khác (https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html).",
    },
    {
      t: "**Lộ secret thì thu hồi ngay**, rồi mới xoá khỏi git: xoá commit không làm key hết hiệu lực.",
      why: "Key đã lộ vẫn dùng được tới khi dịch vụ phía sau thu hồi; viết lại lịch sử git còn làm vỡ link tới commit.",
    },
    "**Không log dữ liệu nhạy cảm**: mật khẩu, token, số thẻ; lỗi trả client không kèm stack trace (xem `code-error-handling`).",
    "**Validate ở biên vẫn cần**, nhưng không thay parameterized query; xem `code-defensive-validation`.",
    "**Kiểm quyền trên từng object**: user A gọi `GET /orders/123` của user B phải bị chặn; xem `auth`.",
  ],
  sections: [
    {
      title: "Ví dụ Python: SQL injection và cách chặn",
      code: {
        lang: "python",
        lines: [
          "import sqlite3",
          "",
          "con = sqlite3.connect(\":memory:\")",
          "con.execute(\"CREATE TABLE users(name TEXT, role TEXT)\")",
          "con.executemany(\"INSERT INTO users VALUES(?, ?)\", [(\"an\", \"user\"), (\"admin\", \"admin\")])",
          "",
          "q = \"' OR TRUE; --\"",
          ["bad = con.execute(f\"SELECT name FROM users WHERE name = '{q}'\").fetchall()", "Ghép chuỗi: input thành một phần câu lệnh."],
          ["print(\"ghép chuỗi:\", bad)", "In cả hai dòng: `[('an',), ('admin',)]`."],
          "",
          ["good = con.execute(\"SELECT name FROM users WHERE name = ?\", (q,)).fetchall()", "Placeholder: driver gửi `q` như dữ liệu (https://docs.python.org/3/library/sqlite3.html#sqlite3-placeholders)."],
          ["print(\"placeholder:\", good)", "In `[]`: không ai tên như vậy."],
          "",
          ["SORT = {\"name\": \"name\", \"role\": \"role\"}", "Tên cột không tham số hoá được, nên dùng allowlist."],
          "def list_users(sort: str, desc: bool):",
          "    col = SORT.get(sort)",
          "    if col is None:",
          "        raise ValueError(\"invalid sort\")",
          ["    direction = \"DESC\" if desc else \"ASC\"", "Chỉ hai giá trị cố định, không ghép chuỗi người dùng."],
          "    return con.execute(f\"SELECT name FROM users ORDER BY {col} {direction}\").fetchall()",
          "",
          "print(list_users(\"name\", desc=True))",
          "try:",
          "    list_users(\"name; DROP TABLE users\", desc=False)",
          "except ValueError as e:",
          "    print(\"400:\", e)",
        ],
      },
    },
  ],
  tips: [
    "Bị hỏi \"chống SQL injection thế nào\": nói parameterized query trước, allowlist cho tên cột, rồi mới tới validate và quyền DB tối thiểu.",
  ],
  cards: [
    ["Vì sao tự escape dấu nháy không đủ chống SQL injection?", "Dễ sót trường hợp; OWASP phản đối mạnh. Dùng parameterized query để driver tách dữ liệu khỏi câu lệnh."],
    ["Tên cột trong `ORDER BY` không dùng placeholder được thì làm sao?", "Map lựa chọn của người dùng sang tên cột cố định trong code (allowlist), hướng chỉ `ASC` hoặc `DESC`."],
    ["Lỡ commit API key lên git thì làm gì trước?", "Thu hồi key ngay và cấp key mới; xoá commit không làm key cũ hết hiệu lực."],
  ],
});
