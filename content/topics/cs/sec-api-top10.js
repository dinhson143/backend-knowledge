BK.topic({
  id: "sec-api-top10",
  track: "cs",
  section: "cs-security",
  title: "OWASP API Security Top 10",
  goal: "Rà API theo rủi ro riêng của API: BOLA, mass assignment, BFLA, abuse luồng nghiệp vụ",
  needs: ["sec-web-attacks", "authz-models"],
  tldr: {
    t: "API lộ **object id, field và function** trực tiếp cho client, nên lỗi hay nằm ở **quyền theo object, theo field, theo function** và ở **giới hạn tài nguyên**, không ở cú pháp.",
    why: "OWASP có danh sách riêng cho API vì rủi ro khác web truyền thống (https://api-security.owasp.org/editions/2023/en/0x11-t10). API2 Broken Authentication nằm ở topic auth, API7 SSRF ở topic sec-web-attacks.",
  },
  story: {
    problem: "`PATCH /users/me` nhận nguyên JSON và gán thẳng vào model: client thêm `\"role\": \"admin\"` và thành admin.",
    idea: "Mỗi request kiểm ba tầng quyền (object, field, function), chỉ nhận field cho phép và giới hạn mọi tài nguyên tốn kém.",
    tradeoff: "Allowlist field và kiểm quyền từng endpoint làm thêm code và dễ lệch khi thêm field mới.",
  },
  diagrams: [
    {
      src: "content/svg/sec-api-top10-three-checks.svg",
      caption: "Request sửa đơn đi qua ba tầng kiểm quyền theo function, object và property, mỗi tầng chặn một rủi ro trong OWASP API Top 10.",
      source: "https://api-security.owasp.org/editions/2023/en/0x11-t10",
    },
  ],
  table: {
    head: ["Rủi ro (API 2023)", "Biểu hiện", "Chặn chính"],
    rows: [
      {
        cells: ["API1 BOLA", "Đổi `id` trong URL hoặc body để đọc, sửa object người khác", "Kiểm quyền trên từng object ở mọi endpoint nhận id"],
        why: "OWASP mô tả đây là endpoint nhận object id mà không kiểm người gọi có quyền với object đó (https://api-security.owasp.org/editions/2023/en/0x11-t10). Cùng bản chất IDOR ở topic sec-web-attacks.",
      },
      {
        cells: ["API3 BOPLA", "Response trả thừa field, request ghi được field không được phép (mass assignment)", "DTO và allowlist cho cả đầu vào lẫn đầu ra"],
        why: "API3 là thiếu kiểm quyền ở cấp từng thuộc tính của object (https://api-security.owasp.org/editions/2023/en/0x11-t10). Cheat sheet khuyên dùng DTO chỉ chứa field người dùng được sửa, không bind input thẳng vào domain object (https://cheatsheetseries.owasp.org/cheatsheets/Mass_Assignment_Cheat_Sheet.html).",
      },
      {
        cells: ["API4 Resource consumption", "Một request tốn CPU, bộ nhớ hoặc gọi dịch vụ trả tiền không giới hạn", "Trần kích thước body, `limit` phân trang, timeout, quota"],
        why: "API4 gồm cả băng thông, CPU, lưu trữ và gọi bên thứ ba có tính phí (https://api-security.owasp.org/editions/2023/en/0x11-t10). Thuật toán giới hạn tốc độ nằm ở topic rate-limiting.",
      },
      {
        cells: ["API5 BFLA", "User thường gọi được endpoint admin vì đoán đúng URL hoặc đổi method", "Một module phân quyền, mặc định từ chối, gán quyền theo function"],
        why: "OWASP khuyên dùng một module phân quyền gọi từ mọi function, deny by default, và đừng coi đường dẫn là ranh giới vì endpoint admin có thể nằm dưới path thường (https://api-security.owasp.org/editions/2023/en/0xa5-broken-function-level-authorization/).",
      },
      {
        cells: ["API6 Business flows", "Bot gom vé, spam đăng ký, lạm dụng mã giới thiệu", "Xác định luồng nhạy cảm, giới hạn theo hành vi và thiết bị"],
        why: "Tác hại là kinh doanh chứ không phải chiếm hệ thống. OWASP gợi ý fingerprint thiết bị chặn headless browser, CAPTCHA, phát hiện thao tác nhanh hơn người, chặn Tor exit node và proxy (https://api-security.owasp.org/editions/2023/en/0xa6-unrestricted-access-to-sensitive-business-flows/).",
      },
      {
        cells: ["API9 Inventory", "Bản `/v1` cũ, host staging, endpoint debug không ai nhớ", "Danh mục API, tài liệu sinh tự động, gỡ bản cũ"],
        why: "OWASP khuyên liệt kê host, môi trường, phiên bản và áp dụng bảo vệ cho mọi phiên bản đang mở, không chỉ bản production mới nhất (https://api-security.owasp.org/editions/2023/en/0xa9-improper-inventory-management/).",
      },
      {
        cells: ["API10 Unsafe consumption", "Tin dữ liệu từ API đối tác và đưa thẳng vào query, URL, file", "Coi dữ liệu đối tác là input không tin cậy, validate"],
        why: "Kẻ tấn công nhắm dịch vụ tích hợp để vào API chính vì developer tin bên thứ ba hơn input người dùng (https://api-security.owasp.org/editions/2023/en/0x11-t10).",
      },
    ],
  },
  points: [
    {
      t: "**Kiểm quyền ở service layer**, không rải ở từng controller: mọi đường vào cùng đi qua một hàm `authorize(user, action, object)`.",
      why: "Kiểm rải rác thì endpoint mới quên kiểm là lỗ hổng; đường vào khác như job, GraphQL resolver hay webhook cũng phải đi qua cùng hàm.",
    },
    {
      t: "**Response dùng serializer allowlist**, không trả thẳng model ORM.",
      why: "Trả nguyên model làm mỗi cột mới thêm vào bảng tự lộ ra ngoài. OWASP khuyên tránh hàm chung như `to_json()` và chọn đúng từng thuộc tính cần trả (https://api-security.owasp.org/editions/2023/en/0xa3-broken-object-property-level-authorization/).",
    },
    "**Mã lỗi thống nhất**: object không tồn tại và object không có quyền trả cùng một mã (thường 404), để không lộ id nào có thật.",
    "**Inventory là việc của pipeline**: sinh OpenAPI từ code, so với traffic thực để tìm endpoint không có trong tài liệu.",
  ],
  sections: [
    {
      title: "Ba tầng quyền cho một request",
      flow: true,
      points: [
        {
          t: "**Tầng function**: user có được gọi hành động này không.",
          why: "Chống BFLA: một module phân quyền chung, mặc định từ chối; đường dẫn không phải ranh giới quyền (https://api-security.owasp.org/editions/2023/en/0xa5-broken-function-level-authorization/).",
        },
        {
          t: "**Tầng object**: object này có thuộc người gọi không.",
          why: "Chống BOLA, rủi ro số 1 của API (https://api-security.owasp.org/editions/2023/en/0x11-t10). Không có quyền và không tồn tại trả cùng mã, thường 404, để không lộ id có thật.",
        },
        {
          t: "**Tầng property**: chỉ nhận field trong allowlist.",
          why: "Chống mass assignment: DTO chỉ có field người dùng được sửa, không bind input thẳng vào model (https://cheatsheetseries.owasp.org/cheatsheets/Mass_Assignment_Cheat_Sheet.html).",
        },
        {
          t: "**Response qua serializer allowlist**, không trả thẳng model ORM.",
          why: "Trả nguyên model làm cột mới thêm vào bảng tự lộ ra ngoài. Đây là nửa còn lại của API3.",
        },
      ],
    },
    {
      title: "Ví dụ: chặn mass assignment và lộ field (Python)",
      code: {
        lang: "python",
        lines: [
          ["USER_WRITABLE = {\"display_name\", \"bio\"}", "Field client được sửa."],
          ["USER_READABLE = {\"id\", \"display_name\", \"bio\"}", "Field được trả ra, không có `role` hay `password_hash`."],
          "",
          "def update_user(current, payload: dict, db):",
          ["    extra = set(payload) - USER_WRITABLE", "Field lạ: từ chối thay vì lặng lẽ bỏ qua."],
          "    if extra:",
          "        raise ValueError(f\"field không được sửa: {sorted(extra)}\")",
          ["    user = db.get_user(current.id)", "Lấy theo người gọi, không theo id trong body."],
          "    for k, v in payload.items():",
          "        setattr(user, k, v)",
          "    db.save(user)",
          ["    return {k: getattr(user, k) for k in USER_READABLE}", "Serializer allowlist cho response."],
          "",
          "def get_order(current, order_id, db):",
          "    order = db.get_order(order_id)",
          ["    if order is None or order.owner_id != current.id:", "BOLA: kiểm chủ sở hữu trên từng object."],
          ["        raise LookupError(\"not found\")", "Cùng một lỗi cho cả hai trường hợp."],
          "    return order",
        ],
      },
    },
  ],
  tips: [
    {
      t: "Khi rà API, hỏi ba câu cho mỗi endpoint: **object nào, field nào, function nào** người gọi được đụng tới.",
      why: "Ba câu này tương ứng BOLA, BOPLA và BFLA, ba rủi ro phân quyền của OWASP API (https://api-security.owasp.org/editions/2023/en/0x11-t10).",
    },
  ],
  cards: [
    ["BOLA khác BFLA ở đâu?", "BOLA: gọi đúng endpoint nhưng với object của người khác. BFLA: gọi endpoint mà vai trò của mình không được phép."],
    ["Mass assignment chặn thế nào?", "DTO hoặc allowlist field được sửa; không bind nguyên JSON vào model."],
    ["Vì sao UUID không thay kiểm quyền?", "Id có thể lộ qua link, log, email; kiểm quyền trên object mới chặn được người có id hợp lệ."],
  ],
});
