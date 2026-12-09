BK.topic({
  id: "sec-web-attacks",
  track: "cs",
  section: "cs-security",
  title: "OWASP Top 10: XSS, SSRF, IDOR",
  goal: "Nhận ra và chặn XSS, SSRF, IDOR và deserialization không an toàn",
  needs: ["net-cors-cookies", "code-secure-coding"],
  tldr: {
    t: "Bốn lỗ hổng: **IDOR** (đổi id là xem dữ liệu người khác), **XSS** (dữ liệu thành script), SSRF (server bị lừa gọi mạng nội bộ), deserialization (dữ liệu thành code).",
    why: "Cả bốn cùng gốc: tin dữ liệu từ ngoài mà không kiểm ở đúng ranh giới.",
  },
  story: {
    problem: "Tính năng \"tải ảnh từ URL\" bị gọi tới `169.254.169.254` và trả về credential của máy chủ.",
    idea: "Kiểm ở ranh giới tin cậy: quyền trên từng object, encode theo ngữ cảnh, allowlist đích đến.",
    tradeoff: "Mỗi lớp kiểm thêm code và dễ chặn nhầm request hợp lệ.",
  },
  diagrams: [
    {
      src: "content/svg/sec-web-attacks-trust-boundaries.svg",
      caption: "IDOR, XSS, SSRF và deserialization nằm ở bốn chỗ khác nhau nơi app tin dữ liệu từ ngoài mà không kiểm.",
      source: "https://top10.owasp.org/2025/A01_2025-Broken_Access_Control/",
    },
  ],
  table: {
    head: ["Lỗ hổng", "Nhóm OWASP 2025", "Chặn chính"],
    rows: [
      {
        cells: ["IDOR", "A01 Broken Access Control", "Kiểm quyền trên từng object"],
        why: "UUID khó đoán chỉ là lớp phụ; vẫn phải kiểm quyền mỗi lần truy cập (https://cheatsheetseries.owasp.org/cheatsheets/Insecure_Direct_Object_Reference_Prevention_Cheat_Sheet.html).",
      },
      {
        cells: ["SSRF", "A01 Broken Access Control", "Allowlist đích, chặn IP nội bộ"],
        why: "OWASP 2025 xếp SSRF (CWE-918) vào A01 (https://top10.owasp.org/2025/A01_2025-Broken_Access_Control/).",
      },
      {
        cells: ["XSS", "A05 Injection", "Encode output theo ngữ cảnh"],
        why: "A05 gồm cả XSS, lỗi rất hay gặp nhưng thường tác động thấp (https://top10.owasp.org/2025/A05_2025-Injection/).",
      },
      {
        cells: ["Deserialization", "A08 Software or Data Integrity", "Không deserialize dữ liệu không tin cậy"],
        why: "CWE-502 nằm trong A08 (https://top10.owasp.org/2025/A08_2025-Software_or_Data_Integrity_Failures/).",
      },
    ],
  },
  points: [
    {
      t: "**IDOR**: `GET /orders/124` trả đơn người khác chỉ vì đổi số. Query kèm chủ sở hữu: `WHERE id = ? AND user_id = ?`.",
      why: "Xác thực chỉ biết bạn là ai. Quyền trên object cụ thể phải kiểm ở mỗi lần đọc, ghi.",
    },
    {
      t: "**XSS**: encode theo nơi dữ liệu rơi vào (HTML, attribute, JS, CSS, URL). Framework escape sẵn; lối thoát như `dangerouslySetInnerHTML` mở lại lỗ.",
      why: "Quy tắc encode theo ngữ cảnh ở https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html. Encode sai ngữ cảnh vẫn chạy được script. User cần nhập HTML thì dùng sanitizer như DOMPurify. Xem XSS & Content Security Policy.",
    },
    "**CSP và cookie `HttpOnly`** chỉ là lớp phụ cho XSS: giảm thiệt hại, không sửa gốc (https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html).",
    {
      t: "**SSRF**: ưu tiên allowlist; buộc dùng denylist thì chặn loopback, dải private, link-local gồm metadata `169.254.169.254`.",
      why: "Nguồn: https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html. Allowlist tên miền không chặn được **DNS rebinding**. Resolve, kiểm IP, rồi kết nối đúng IP đã kiểm; tắt redirect tự động.",
    },
    {
      t: "**Deserialization**: `pickle.loads` có thể **chạy code tuỳ ý** khi unpickle. Dữ liệu từ ngoài dùng JSON; cần pickle thì ký bằng HMAC.",
      why: "Cảnh báo này nằm ở https://docs.python.org/3/library/pickle.html. Pickle lưu cả cách dựng lại object, gồm lời gọi hàm. JSON chỉ chứa dữ liệu nên không có đường chạy code.",
    },
  ],
  sections: [
    {
      title: "Ví dụ: chặn SSRF tới địa chỉ không public (Python)",
      code: {
        lang: "python",
        lines: [
          "import ipaddress",
          "import socket",
          "",
          "def resolve_public(host, port=443):",
          "    infos = socket.getaddrinfo(host, port, proto=socket.IPPROTO_TCP)",
          "    ips = {ipaddress.ip_address(info[4][0]) for info in infos}",
          "    for ip in ips:",
          ["        if not ip.is_global:", "Loopback, private, link-local đều không global."],
          "            raise ValueError(f\"chặn địa chỉ không public: {ip}\")",
          ["    return ips", "Kết nối tới đúng các IP này, không resolve lại tên (chống DNS rebinding)."],
          "",
          "for host in [\"127.0.0.1\", \"169.254.169.254\", \"10.0.0.5\"]:",
          "    try:",
          "        resolve_public(host)",
          "    except ValueError as e:",
          ["        print(e)", "Cả ba đều bị chặn."],
        ],
      },
    },
  ],
  tips: [
    "Gặp tính năng nhận URL từ user, nói ngay SSRF: allowlist, chặn IP nội bộ, tắt redirect, giới hạn thời gian và kích thước.",
  ],
  cards: [
    ["IDOR là gì, chặn ở đâu?", "Đổi id để truy cập object của người khác. Chặn bằng kiểm quyền trên từng object ở server."],
    ["\"Tải ảnh từ URL\" có rủi ro gì?", "SSRF: server gọi vào mạng nội bộ hoặc metadata endpoint thay kẻ tấn công."],
    ["Vì sao không `pickle.loads` dữ liệu người dùng?", "Unpickle có thể chạy code tuỳ ý. Dùng JSON, hoặc ký HMAC nếu buộc dùng pickle."],
  ],
});
