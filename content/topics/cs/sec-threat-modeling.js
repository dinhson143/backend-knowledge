BK.topic({
  id: "sec-threat-modeling",
  track: "cs",
  section: "cs-security",
  title: "Threat Modeling (STRIDE)",
  goal: "Liệt kê mối đe doạ theo STRIDE cho một thiết kế và chọn biện pháp",
  needs: ["sec-web-attacks", "auth"],
  tldr: {
    t: "**Threat modeling** là liệt kê mối đe doạ ngay lúc thiết kế. Vẽ sơ đồ luồng dữ liệu, đánh dấu **trust boundary**, rồi duyệt từng luồng qua sáu loại STRIDE.",
    why: "Sửa lỗ hổng khi còn là sơ đồ rẻ hơn sau khi đã code; OWASP khuyên làm sớm và cập nhật khi hệ thống đổi (https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html).",
  },
  story: {
    problem: "API upload chạy rồi mới có người hỏi: ai được tải, file chứa gì, log có chứng minh ai tải không.",
    idea: "Hỏi bốn câu: đang làm gì, cái gì có thể hỏng, làm gì với nó, đã đủ tốt chưa.",
    tradeoff: "Liệt kê đủ mọi mối đe doạ tốn thời gian, nên xếp ưu tiên theo tác động.",
  },
  diagrams: [
    {
      src: "content/svg/sec-threat-modeling-upload-dfd.svg",
      caption: "Sơ đồ luồng dữ liệu của API upload có hai trust boundary, mỗi mũi tên được hỏi qua sáu loại STRIDE.",
      source: "https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html",
    },
  ],
  table: {
    head: ["STRIDE", "Vi phạm", "Ví dụ với API upload"],
    rows: [
      { cells: ["Spoofing", "Danh tính", "Dùng token người khác để tải file lên"], why: "Microsoft mô tả Spoofing là dùng trái phép thông tin xác thực của người khác (https://learn.microsoft.com/en-us/azure/security/develop/threat-modeling-tool-threats)." },
      ["Tampering", "Toàn vẹn", "Sửa file trên đường truyền hoặc trong kho"],
      ["Repudiation", "Chống chối bỏ", "User chối đã tải file, không có log"],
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
      t: "**Trust boundary** là chỗ mức tin cậy đổi: Internet vào gateway, service vào database, bên thứ ba. OWASP: thường là điểm tấn công khả dĩ (https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html).",
      why: "Dữ liệu qua ranh giới là dữ liệu chưa kiểm; mọi biện pháp xác thực, validate, mã hoá nên đặt tại đó.",
    },
    {
      t: "**Biện pháp upload**: allowlist đuôi, kiểm loại file thật, không tin `Content-Type`, server đặt tên file, giới hạn size, lưu ngoài webroot, xác thực (https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html).",
      why: "Header do client gửi nên giả được. Mỗi biện pháp chặn một phần rủi ro, không cái nào đủ một mình.",
    },
    {
      t: "**Bốn cách xử lý đe doạ**: mitigate (giảm), eliminate (bỏ tính năng), transfer (chuyển trách nhiệm cho bên khác), accept (chấp nhận, ghi lý do).",
      why: "OWASP liệt kê bốn lựa chọn này cho câu hỏi \"sẽ làm gì với nó\" (https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html). Transfer không làm rủi ro nhỏ đi; vẫn phải ghi ai giữ phần rủi ro còn lại.",
    },
  ],
  sections: [
    {
      title: "Bốn câu hỏi trên một sơ đồ",
      flow: true,
      points: [
        {
          t: "**Đang làm gì**: vẽ external entity, process, kho dữ liệu và luồng giữa chúng.",
          why: "Sơ đồ luồng dữ liệu là đầu vào cho mọi bước sau; thiếu một luồng là bỏ sót mọi đe doạ trên luồng đó (https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html).",
        },
        {
          t: "**Gạch trust boundary** ở chỗ mức tin cậy đổi.",
          why: "Internet vào gateway, service vào kho dữ liệu là ví dụ. Đây thường là điểm tấn công, nên xác thực, validate, mã hoá đặt tại đó.",
        },
        {
          t: "**Cái gì có thể sai**: hỏi từng mũi tên qua sáu loại STRIDE.",
          why: "Đi theo mũi tên thay vì theo thành phần giúp không sót luồng. Ví dụ: token giả là Spoofing, thiếu log ai tải là Repudiation.",
        },
        {
          t: "**Làm gì với nó**: mitigate, eliminate, transfer hoặc accept, rồi kiểm lại.",
          why: "Câu cuối \"đã đủ tốt chưa\" buộc kiểm biện pháp có thật sự chặn đe doạ đã nêu. Accept phải ghi lý do và ai giữ rủi ro còn lại.",
        },
      ],
    },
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
