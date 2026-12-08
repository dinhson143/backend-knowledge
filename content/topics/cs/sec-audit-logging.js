BK.topic({
  id: "sec-audit-logging",
  track: "cs",
  section: "cs-security",
  title: "Audit log và log bảo mật",
  goal: "Chọn sự kiện bảo mật cần ghi, giữ log không bị sửa và không lộ dữ liệu nhạy cảm",
  needs: ["observability", "authz-models"],
  tldr: {
    t: "Ghi **ai làm gì, lên cái gì, khi nào, kết quả** cho mọi sự kiện bảo mật; lưu **tách khỏi log ứng dụng**, phát hiện được sửa xoá, **không ghi secret hay mật khẩu**.",
    why: "Không có log thì không điều tra được sự cố và không phát hiện được brute force hay lạm quyền (https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html).",
  },
  story: {
    problem: "Dữ liệu khách bị tải hàng loạt bằng tài khoản admin; log chỉ có lỗi 500 nên không biết ai, từ đâu và lấy gì.",
    idea: "Audit log là bản ghi riêng, có cấu trúc, chỉ thêm vào, đủ để dựng lại hành động nhạy cảm.",
    tradeoff: "Ghi nhiều tốn lưu trữ và dễ lộ dữ liệu cá nhân; ghi ít thì mù khi điều tra.",
  },
  diagrams: [
    {
      src: "content/svg/sec-audit-logging-hash-chain.svg",
      caption: "Mỗi bản ghi giữ hash của bản ghi trước, nên sửa một bản ghi làm chuỗi gãy, và hash mới nhất neo ở nơi khác là chỗ phát hiện.",
      source: "https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html",
    },
  ],
  table: {
    head: ["Nhóm sự kiện", "Ví dụ cần ghi", "Dùng để"],
    rows: [
      {
        cells: ["Xác thực", "Đăng nhập thành công và thất bại, đổi hoặc reset mật khẩu, bật tắt MFA", "Phát hiện brute force, stuffing"],
        why: "OWASP liệt kê thành công và thất bại xác thực để phát hiện brute force, credential stuffing và password spraying (https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html).",
      },
      {
        cells: ["Phân quyền", "Bị từ chối quyền, đổi role, tạo hoặc thu hồi token", "Phát hiện lạm quyền, dò BOLA"],
        why: "OWASP nêu lỗi kiểm soát truy cập và lỗi session (ví dụ JWT không hợp lệ) là sự kiện cần ghi (https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html).",
      },
      {
        cells: ["Dữ liệu nhạy cảm", "Đọc hoặc xuất hàng loạt, import, upload file", "Truy vết rò rỉ"],
        why: "OWASP gồm truy cập dữ liệu nhạy cảm, import và export dữ liệu, upload file trong nhóm hành động rủi ro cao (https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html).",
      },
      {
        cells: ["Quản trị và cấu hình", "Thao tác admin, đổi cấu hình, dùng tài khoản break-glass, dùng hoặc xoay key", "Kiểm toán, phát hiện thay đổi trái phép"],
        why: "OWASP liệt kê quản trị user và quyền, hoạt động admin, tài khoản dùng chung hoặc break-glass, dùng và xoay khoá mã hoá (https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html).",
      },
    ],
  },
  points: [
    {
      t: "**Mỗi bản ghi đủ năm phần**: thời điểm, nơi phát sinh, chủ thể, hành động và đối tượng, kết quả; kèm id tương quan.",
      why: "OWASP mô tả cấu trúc when, where, who, what và một interaction id để nối các sự kiện liên quan (https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html). Id tương quan nối với trace id ở topic observability.",
    },
    {
      t: "**Không ghi nguyên văn**: mật khẩu, session id, access token, khoá, connection string, dữ liệu thẻ và thông tin cá nhân nhạy cảm.",
      why: "OWASP dặn bỏ, che, băm hoặc mã hoá các giá trị này trước khi ghi, giả danh hoá dữ liệu cá nhân và xoá tham số nhạy cảm trong URL (https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html).",
    },
    {
      t: "**Chống log injection**: dùng định dạng có cấu trúc (JSON) và mã hoá giá trị người dùng nhập.",
      why: "Kẻ tấn công chèn CR, LF để giả bản ghi trong log dạng văn bản; OWASP khuyên định dạng có cấu trúc, làm sạch ký tự phân cách và giới hạn kích thước (https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html).",
    },
    {
      t: "**Chống sửa và xoá**: gửi log ngay tới nơi ghi một chiều, phát hiện bản ghi bị sửa hoặc mất, cảnh báo khi log ngừng.",
      why: "OWASP yêu cầu tamper detection, chuyển log sang phương tiện chỉ đọc sớm nhất có thể, ghi lại mọi truy cập log và phát hiện khi việc ghi log dừng (https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html). Chuỗi băm chỉ có tác dụng khi hash mới nhất được neo ở nơi kẻ tấn công không ghi được; ai có quyền ghi cả kho thì tính lại được cả chuỗi.",
    },
    {
      t: "**Tách quyền**: tài khoản ghi log chỉ được thêm, người đọc log là nhóm khác, truy cập log cũng bị ghi.",
      why: "OWASP gợi ý tài khoản database riêng với quyền rất hạn chế để ghi log, tách phân vùng và giới hạn người đọc (https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html).",
    },
    {
      t: "**Thời gian lưu theo yêu cầu pháp lý và hợp đồng**, không quá ngắn và không giữ vô hạn.",
      why: "OWASP dặn không huỷ log trước hạn lưu và không giữ quá hạn; hạn do quy định pháp lý và hợp đồng quyết định (https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html).",
    },
  ],
  sections: [
    {
      title: "Ghi một bản audit không sửa được",
      flow: true,
      points: [
        {
          t: "**Ghi bản ghi có cấu trúc**: khi nào, ai, làm gì lên cái gì, kết quả, trace id.",
          why: "Thiếu một phần thì không dựng lại được hành động khi điều tra. Bỏ hoặc che mật khẩu, token, session id trước khi ghi (https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html).",
        },
        {
          t: "**Nối chuỗi**: bản ghi giữ hash của bản ghi trước trong `prev`.",
          why: "Sửa một bản ghi làm hash của nó đổi, nên `prev` của bản sau không còn khớp. JSON có cấu trúc cũng chặn chèn dòng giả bằng CR, LF.",
        },
        {
          t: "**Gửi ngay sang kho ghi một chiều**; tài khoản ghi chỉ được thêm.",
          why: "OWASP yêu cầu chuyển log sang phương tiện chỉ đọc sớm nhất có thể và ghi lại mọi truy cập log. Người đọc log là nhóm khác người ghi.",
        },
        {
          t: "**Neo hash mới nhất** ở nơi kẻ tấn công không ghi được.",
          why: "Ai có quyền ghi cả kho thì tính lại được cả chuỗi; chỉ khi so với neo mới phát hiện được. Cảnh báo luôn khi log ngừng chảy.",
        },
      ],
    },
    {
      title: "Ví dụ: audit log có chuỗi băm phát hiện sửa (Python)",
      code: {
        lang: "python",
        lines: [
          "import hashlib, json, time",
          "",
          "def audit(prev_hash, actor, action, target, result, trace_id):",
          "    rec = {",
          ["        \"ts\": time.time(), \"actor\": actor, \"action\": action,", "Ai, làm gì."],
          ["        \"target\": target, \"result\": result, \"trace_id\": trace_id,", "Lên cái gì, kết quả, id tương quan."],
          ["        \"prev\": prev_hash,", "Nối với bản ghi trước."],
          "    }",
          ["    body = json.dumps(rec, sort_keys=True, ensure_ascii=True)", "JSON thoát ký tự điều khiển, chống chèn dòng."],
          "    rec[\"hash\"] = hashlib.sha256(body.encode()).hexdigest()",
          ["    return rec", "Gửi sang kho ghi một chiều, giữ rec[\"hash\"] làm prev kế tiếp."],
          "",
          "r1 = audit(\"0\" * 64, \"admin:7\", \"export\", \"customers\", \"ok\", \"t-1\")",
          "r2 = audit(r1[\"hash\"], \"admin:7\", \"delete\", \"customer:9\", \"denied\", \"t-1\")",
          ["print(r2[\"prev\"] == r1[\"hash\"])", "In True; sửa r1 thì hash đổi và chuỗi gãy."],
        ],
      },
    },
  ],
  tips: [
    { t: "Phân biệt **log ứng dụng** (gỡ lỗi, xoay vòng nhanh) và **audit log** (trách nhiệm, giữ lâu, chỉ thêm).", why: "Dùng audit log để phát hiện tấn công bằng rule và cảnh báo: xem Security Monitoring & Detection." },
  ],
  cards: [
    ["Audit log cần những trường nào?", "Khi nào, ở đâu, ai, làm gì lên đối tượng nào, kết quả, cộng id tương quan."],
    ["Những gì không được ghi nguyên văn vào log?", "Mật khẩu, session id, token, khoá, connection string, dữ liệu thẻ và thông tin cá nhân nhạy cảm chưa che."],
    ["Làm sao biết log bị sửa?", "Gửi sang nơi ghi một chiều, dùng chuỗi băm hoặc chữ ký, và cảnh báo khi log ngừng hoặc mất bản ghi."],
  ],
});
