BK.topic({
  id: "sec-injection",
  track: "cs",
  section: "cs-security",
  title: "Injection ngoài SQL: XXE, SSTI, NoSQL",
  goal: "Nhận ra injection vào XML parser, template, NoSQL, đường dẫn file và chặn bằng API an toàn",
  needs: ["code-secure-coding", "sec-web-attacks"],
  tldr: {
    t: "**Injection** xảy ra khi input đi vào một **interpreter** (bộ thông dịch): shell, XML parser, template, query NoSQL, đường dẫn file. Chặn bằng API tách dữ liệu khỏi lệnh và tắt tính năng parser thừa.",
    why: "OWASP Top 10 2025 xếp Injection ở A05 và kể các loại SQL, NoSQL, OS command, ORM, LDAP, EL/OGNL (https://top10.owasp.org/2025/A05_2025-Injection). SQL injection và command injection cơ bản: xem Secure Coding căn bản.",
  },
  story: {
    problem: "Team dùng parameterized query khắp nơi, nhưng endpoint nhận XML và endpoint tải file vẫn lộ file cấu hình của server.",
    idea: "Liệt kê mọi interpreter nhận input, rồi dùng API an toàn riêng của từng cái.",
    tradeoff: "Tắt DTD, sandbox template, kiểm kiểu input làm mất vài tính năng và phải rà từng thư viện.",
  },
  table: {
    head: ["Interpreter", "Tấn công", "Chặn chính"],
    rows: [
      {
        cells: ["Shell", "Ký tự như `;` trong tham số ghép vào lệnh.", "Gọi lệnh bằng list đối số, không bật `shell=True`."],
        why: "`subprocess` không tự gọi shell nên ký tự đặc biệt của shell trong tham số không có tác dụng (https://docs.python.org/3/library/subprocess.html#security-considerations).",
      },
      {
        cells: ["Đường dẫn file", "`../` hoặc `%2e%2e%2f` thoát khỏi thư mục gốc.", "Map id sang file, hoặc resolve rồi kiểm nằm trong thư mục gốc."],
        why: "OWASP liệt kê cả dạng mã hoá hai lần như `%252e%252e%255c` và dạng overlong `..%c0%af`, nên lọc chuỗi `../` không đủ (https://community.owasp.org/attacks/Path_Traversal).",
      },
      {
        cells: ["XML parser", "XXE (XML external entity): entity ngoài đọc file local hoặc gọi URL nội bộ.", "Tắt DTD; Python dùng `defusedxml` cho XML không tin cậy."],
        why: "OWASP: tắt DTD khi có thể; nếu cần DTD thì tắt resolve entity ngoài, tắt nạp DTD ngoài và giới hạn mở rộng entity (https://cheatsheetseries.owasp.org/cheatsheets/XML_External_Entity_Prevention_Cheat_Sheet.html).",
      },
      {
        cells: ["Template engine", "SSTI (server-side template injection): user gửi chính template.", "Input chỉ là biến truyền vào template, không bao giờ là template."],
        why: "Jinja cho render template không tin cậy bằng sandbox, chặn truy cập code nguy hiểm bằng `SecurityError` (https://jinja.palletsprojects.com/en/stable/sandbox/). Suy ra: template không sandbox thì không có lớp chặn đó.",
      },
      {
        cells: ["Query NoSQL", "Gửi object `{\"$ne\": \"\"}` thay chuỗi, điều kiện query bị đổi.", "Kiểm input là chuỗi hoặc số trước khi dựng filter."],
        why: "MongoDB hiểu `$ne` là toán tử \"khác\". Dựng filter bằng object vẫn không chặn được khi chính giá trị của user là object (https://cheatsheetseries.owasp.org/cheatsheets/NoSQL_Security_Cheat_Sheet.html).",
      },
      ["LDAP filter", "Ký tự `*`, `(`, `)` làm đổi filter tìm user.", "Escape giá trị trước khi ghép filter. Xem LDAP và Kerberos."],
    ],
  },
  sections: [
    {
      title: "Nguyên tắc chung",
      points: [
        {
          t: "**Tìm mọi interpreter** — chỗ nào ghép input thành chuỗi rồi đưa thứ khác parse là chỗ có thể bị injection.",
          why: "OWASP định nghĩa: input không tin cậy tới một interpreter như trình duyệt, database, command line và được chạy như một phần của lệnh (https://top10.owasp.org/2025/A05_2025-Injection).",
        },
        {
          t: "**API an toàn trước, validate sau** — allowlist phía server chỉ là lớp phụ.",
          why: "Nhiều input hợp lệ vẫn cần ký tự đặc biệt, nên validate không chặn trọn được. API tham số hoá tránh hẳn việc interpreter đọc dữ liệu thành lệnh (https://top10.owasp.org/2025/A05_2025-Injection).",
        },
        {
          t: "**Escape là phương án cuối** — dễ sai, và tên bảng, tên cột thì không escape được.",
          why: "OWASP gọi kỹ thuật escape là dễ lỗi và dễ gãy khi hệ thống bên dưới đổi (https://top10.owasp.org/2025/A05_2025-Injection). Identifier do user chọn thì map qua allowlist.",
        },
        {
          t: "**Tắt tính năng parser không dùng** — DTD của XML, server-side JavaScript của MongoDB.",
          why: "`$where`, `$function`, `$accumulator` chạy JavaScript trên server; tắt bằng `--noscripting` hoặc `security.javascriptEnabled: false` (https://www.mongodb.com/docs/manual/core/server-side-javascript/). OWASP khuyên tắt server-side scripting khi không cần (https://cheatsheetseries.owasp.org/cheatsheets/NoSQL_Security_Cheat_Sheet.html).",
        },
      ],
    },
    {
      title: "XXE, SSTI và NoSQL: điều hay bị hỏi",
      points: [
        {
          t: "**XXE gây ba hậu quả**: lộ file local, SSRF, cạn tài nguyên.",
          why: "OWASP: XXE có thể làm lộ file local, gây SSRF hoặc làm cạn tài nguyên (https://cheatsheetseries.owasp.org/cheatsheets/XML_External_Entity_Prevention_Cheat_Sheet.html). Suy ra từ tên gọi: parser tự nạp nội dung entity ngoài trỏ tới, nên đích là file hay URL nội bộ đều bị đọc. SSRF ở tầng hạ tầng: xem SSRF: egress proxy và metadata.",
        },
        {
          t: "**XXE không phải DoS duy nhất** — entity lồng nhau (billion laughs) vẫn làm nổ bộ nhớ.",
          why: "Docs Python: Expat dưới 2.7.2 có thể dính billion laughs, quadratic blowup và large tokens; kiểm bằng `pyexpat.EXPAT_VERSION` (https://docs.python.org/3/library/xml.html). Module `xmlrpc` dính decompression bomb.",
        },
        {
          t: "**Sandbox template chưa đủ một mình** — template nhỏ vẫn sinh output rất lớn.",
          why: "Jinja ghi rõ sandbox không phải giải pháp an toàn tuyệt đối và khuyên đặt giới hạn CPU, bộ nhớ cho app; chỉ truyền vào template dữ liệu cần dùng (https://jinja.palletsprojects.com/en/stable/sandbox/).",
        },
        {
          t: "**NoSQL injection đi qua JSON body** — JSON cho client gửi object ở chỗ app chờ chuỗi.",
          why: "Ví dụ minh hoạ (suy ra từ nghĩa của `$ne`): form login nhận `{\"password\": {\"$ne\": \"\"}}` thì điều kiện thành \"mật khẩu khác rỗng\". OWASP khuyên kiểm kiểu scalar trước khi dựng filter và không cho client tự gửi toán tử (https://cheatsheetseries.owasp.org/cheatsheets/NoSQL_Security_Cheat_Sheet.html).",
        },
      ],
    },
    {
      title: "Path traversal: kiểm đường dẫn đúng cách",
      points: [
        {
          t: "**Ưu tiên id thay tên file** — user gửi id, server tra bảng ra file thật.",
          why: "OWASP khuyên tránh đưa input vào lời gọi file system, chỉ nhận giá trị đã biết là tốt, và dùng index hay id thay tên file (https://community.owasp.org/attacks/Path_Traversal).",
        },
        {
          t: "**Resolve trước rồi mới so** — `Path.resolve()` bỏ `..` và đi theo symlink.",
          why: "Docs Python: `resolve()` là method duy nhất loại bỏ `..`. `is_relative_to()` chỉ so chuỗi, không coi `..` là đặc biệt, nên gọi trên đường dẫn chưa resolve sẽ cho kết quả sai (https://docs.python.org/3/library/pathlib.html).",
        },
        {
          t: "**Bẫy đường dẫn tuyệt đối** — `base / \"/etc/passwd\"` cho ra `/etc/passwd`, bỏ mất thư mục gốc.",
          why: "Toán tử `/` của pathlib bỏ phần trước khi đối số là đường dẫn tuyệt đối, giống `os.path.join()` (https://docs.python.org/3/library/pathlib.html). Vì vậy bước kiểm nằm trong thư mục gốc là bắt buộc, không chỉ lọc `..`.",
        },
      ],
      code: {
        lang: "python",
        lines: [
          "import tempfile",
          "from pathlib import Path",
          "",
          ["base = Path(tempfile.mkdtemp()).resolve()", "Thư mục gốc cũng phải resolve."],
          "(base / \"a.txt\").write_text(\"ok\")",
          "",
          "def safe_path(name: str) -> Path:",
          ["    p = (base / name).resolve()", "Bỏ `..`, đi theo symlink."],
          ["    if not p.is_relative_to(base):", "Python 3.9+"],
          "        raise PermissionError(name)",
          "    return p",
          "",
          ["print(safe_path(\"a.txt\").read_text())", "ok"],
          "for bad in [\"../etc/passwd\", \"/etc/passwd\"]:",
          "    try:",
          "        safe_path(bad)",
          "    except PermissionError as e:",
          ["        print(\"chặn\", e)", "In hai dòng \"chặn\"."],
        ],
      },
    },
  ],
  tips: [
    "Bị hỏi về injection: kể các interpreter (SQL, shell, XML, template, NoSQL, file path) rồi nói API an toàn của từng cái.",
  ],
  cards: [
    ["OWASP khuyên chặn XXE thế nào?", "Tắt DTD khi có thể; cần DTD thì tắt entity ngoài. Python parse XML không tin cậy bằng `defusedxml`."],
    ["Vì sao kiểm kiểu input chặn được NoSQL injection?", "Kẻ tấn công gửi object chứa toán tử như `$ne` thay chuỗi; chỉ nhận chuỗi hoặc số thì toán tử không vào được filter."],
    ["Vì sao phải `resolve()` trước `is_relative_to()`?", "`is_relative_to()` chỉ so chuỗi; `base/../etc` vẫn bắt đầu bằng `base` nên lọt nếu chưa bỏ `..` và symlink."],
  ],
});
