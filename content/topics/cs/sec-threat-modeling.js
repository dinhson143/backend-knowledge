BK.topic({
  id: "sec-threat-modeling",
  track: "cs",
  section: "cs-security",
  title: "Threat Modeling (STRIDE)",
  goal: "Liệt kê mối đe doạ theo STRIDE cho một thiết kế và chọn biện pháp",
  needs: ["sec-web-attacks", "auth"],
  tldr: {
    t: "**Threat modeling** là liệt kê mối đe doạ ngay lúc thiết kế. Vẽ sơ đồ luồng dữ liệu, đánh dấu **trust boundary**, rồi duyệt từng luồng qua sáu loại **STRIDE**.",
    why: "Sửa lỗ hổng khi còn là sơ đồ rẻ hơn sau khi đã code; OWASP khuyên làm sớm và cập nhật khi hệ thống đổi (https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html).",
  },
  story: {
    problem: "API upload file chạy được rồi mới có người hỏi: ai được tải, file chứa gì, log có chứng minh được ai đã tải không.",
    idea: "Hỏi bốn câu: đang làm gì, cái gì có thể hỏng, làm gì với nó, đã đủ tốt chưa.",
    tradeoff: "Liệt kê đủ mọi mối đe doạ tốn thời gian, nên xếp ưu tiên theo tác động.",
  },
  table: {
    head: ["STRIDE", "Vi phạm", "Ví dụ với API upload"],
    rows: [
      { cells: ["Spoofing", "Danh tính", "Dùng token của người khác để tải file lên"], why: "Microsoft mô tả Spoofing là dùng trái phép thông tin xác thực của người khác (https://learn.microsoft.com/en-us/azure/security/develop/threat-modeling-tool-threats)." },
      ["Tampering", "Toàn vẹn", "Sửa file trên đường truyền hoặc trong kho"],
      ["Repudiation", "Chống chối bỏ", "User chối đã tải file mà không có log"],
      ["Information Disclosure", "Bảo mật", "Đoán URL để đọc file người khác"],
      ["Denial of Service", "Sẵn sàng", "Upload file khổng lồ hoặc zip bom"],
      ["Elevation of Privilege", "Phân quyền", "File thực thi được chạy trên server"],
    ],
  },
  points: [
    {
      t: "**Bốn câu hỏi**: đang làm gì, cái gì có thể sai, sẽ làm gì với nó, đã đủ tốt chưa (https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html).",
      why: "Câu cuối buộc quay lại kiểm: biện pháp có thật sự chặn mối đe doạ đã nêu không.",
    },
    "**Data flow diagram** (sơ đồ luồng dữ liệu) cần rõ trust boundary, luồng dữ liệu, kho dữ liệu, process và external entity (https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html).",
    {
      t: "**Trust boundary** là chỗ mức tin cậy đổi: Internet vào gateway, service vào database, service sang bên thứ ba. OWASP nói chúng thường là điểm tấn công khả dĩ (https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html).",
      why: "Dữ liệu qua ranh giới là dữ liệu chưa kiểm; mọi biện pháp xác thực, validate, mã hoá nên đặt tại đó.",
    },
    "**STRIDE** là mnemonic của sáu loại đe doạ: Spoofing, Tampering, Repudiation, Information Disclosure, Denial of Service, Elevation of Privilege. Microsoft dùng nó để đặt câu hỏi cho từng luồng (https://learn.microsoft.com/en-us/azure/security/develop/threat-modeling-tool-threats).",
    {
      t: "**Biện pháp cho upload**: allowlist đuôi file, kiểm loại file thật thay vì header `Content-Type`, đặt tên file phía server, giới hạn kích thước, lưu ngoài webroot, bắt xác thực (https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html).",
      why: "Header do client gửi nên giả được. Mỗi biện pháp chặn một dòng STRIDE, không cái nào đủ một mình.",
    },
    "**Ghi lại và xếp hạng**: mỗi mối đe doạ ghi biện pháp, người chịu trách nhiệm và mức ưu tiên; mối đe doạ chấp nhận rủi ro thì ghi rõ lý do.",
  ],
  tips: [
    "Khi được hỏi bảo mật cho một thiết kế, vẽ nhanh ba hộp, gạch trust boundary, rồi đi STRIDE theo từng mũi tên.",
    "Mỗi loại đe doạ nêu một biện pháp cụ thể và nhắc điều không phòng được còn lại (rủi ro chấp nhận).",
  ],
  cards: [
    ["STRIDE gồm những gì?", "Spoofing, Tampering, Repudiation, Information Disclosure, Denial of Service, Elevation of Privilege."],
    ["Trust boundary nằm ở đâu trong sơ đồ?", "Ở chỗ mức tin cậy đổi, như Internet vào gateway hoặc service vào database; đặt kiểm tra tại đó."],
    ["Khi nào làm threat modeling?", "Sớm, lúc thiết kế, và cập nhật khi hệ thống đổi (OWASP)."],
  ],
});
