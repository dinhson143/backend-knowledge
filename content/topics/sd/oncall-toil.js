BK.topic({
  id: "oncall-toil",
  track: "sd",
  section: "sd-core",
  title: "On-call, runbook & Toil",
  goal: "Thiết kế ca trực bền vững, alert hành động được và giảm việc lặp thủ công",
  needs: ["incident-response"],
  tldr: {
    t: "On-call bền vững cần alert **hành động được**, runbook, ít page mỗi ca và giới hạn **toil**; vượt ngưỡng thì dừng việc mới để sửa gốc.",
    why: "Sách SRE đặt mốc khoảng 2 sự cố mỗi ca 12 giờ và toil dưới 50% thời gian (https://sre.google/sre-book/being-on-call/, https://sre.google/sre-book/eliminating-toil/).",
  },
  story: {
    problem: "Điện thoại rung 30 lần mỗi đêm, phần lớn tự hết, người trực kiệt sức và bỏ qua cả page thật.",
    idea: "Chỉ page khi triệu chứng đe doạ SLO và có việc để làm; phần còn lại thành ticket hoặc được tự động hoá.",
    tradeoff: "Phải đầu tư viết runbook, tự động hoá và dọn alert thay vì chạy tính năng mới.",
  },
  diagrams: [
    {
      src: "content/svg/oncall-toil-routing.svg",
      caption: "Mỗi tín hiệu vận hành đi về một kênh: page kèm runbook, ticket, dashboard hoặc backlog toil để tự động hoá.",
      source: "https://sre.google/sre-book/being-on-call/",
    },
  ],
  table: {
    head: ["Tín hiệu", "Kênh", "Điều kiện"],
    rows: [
      {
        cells: ["Triệu chứng đe doạ SLO", "Page", "Cần người xử lý ngay"],
        why: "Alert page phải gắn với triệu chứng ảnh hưởng người dùng và hành động được (https://sre.google/sre-book/being-on-call/). Ngưỡng burn rate và rule hai cửa sổ: xem SLO & Alerting thực chiến.",
      },
      {
        cells: ["Suy giảm chậm, chưa vượt SLO", "Ticket", "Xử lý trong giờ làm việc"],
        why: "Không đánh thức người vì việc chờ được đến sáng; ngưỡng ticket và page tách theo burn rate (https://sre.google/workbook/alerting-on-slos/).",
      },
      ["Nguyên nhân nội bộ (CPU, disk 70%)", "Dashboard", "Không alert nếu chưa có triệu chứng"],
      ["Việc lặp, thủ công, tự động hoá được", "Backlog toil", "Đo, xếp hạng, tự động hoá"],
    ],
  },
  points: [
    {
      t: "**Mốc tải on-call**: khoảng 2 sự cố mỗi ca 12 giờ; nhiều hơn là dấu hiệu quá tải.",
      why: "Mỗi sự cố tốn khoảng 6 giờ xử lý và hậu kiểm. Giữ số page thấp thì người trực có thời gian sửa gốc thay vì chữa cháy (https://sre.google/sre-book/being-on-call/).",
    },
    {
      t: "**Cơ cấu ca**: tối thiểu 8 kỹ sư nếu một site, 6 kỹ sư mỗi site nếu hai site; có primary và secondary.",
      why: "Con số này giữ mỗi người trực không quá 25% thời gian: ca một tuần, tám người thì mỗi người trực một tuần mỗi tháng. Hai site cho phép follow-the-sun, tránh trực đêm (https://sre.google/sre-book/being-on-call/).",
    },
    {
      t: "**Runbook** ghi triệu chứng, cách kiểm tra, cách giảm thiểu và khi nào leo thang, gắn thẳng vào alert.",
      why: "Người trực lúc 3 giờ sáng không nên phải nhớ hay đoán. Sách SRE gọi nó là playbook, tạo kèm mỗi alert và dần chuyển bước lặp thành tự động hoá (https://sre.google/workbook/on-call/).",
    },
    {
      t: "**Toil** là việc vận hành thủ công, lặp lại, tự động hoá được, không để lại giá trị lâu dài.",
      why: "Toil cũng bị động và tăng tuyến tính theo quy mô. Google giữ toil dưới 50% thời gian mỗi SRE để còn thời gian làm kỹ thuật; toil nhiều gây kẹt sự nghiệp, kiệt sức và biến đội thành đội vận hành (https://sre.google/sre-book/eliminating-toil/).",
    },
    {
      t: "**Quá tải thì giảm tải**, không chịu đựng: đặt mục tiêu quý, mượn người, nhờ đội dev nhận lại pager.",
      why: "Trả pager là biện pháp cực đoan, hiếm dùng: đội dev trực một mình đến khi hệ thống đạt chuẩn của SRE (https://sre.google/sre-book/being-on-call/).",
    },
    {
      t: "**Đo sức khoẻ ca trực**: số page mỗi ca, tỉ lệ page vô ích, thời gian xử lý.",
      why: "Tỉ lệ alert trên sự cố gần 1:1 cho thấy alert gom đúng nhóm (https://sre.google/sre-book/being-on-call/). Số đo cho phép đặt mục tiêu và so sánh qua quý.",
    },
  ],
  tips: [
    "Nói về on-call thì nêu cả con người: giới hạn page, bàn giao rõ và quyền sửa gốc, không chỉ công cụ.",
  ],
  cards: [
    ["Alert nào đáng page?", "Triệu chứng đe doạ SLO, cần người làm ngay và có hành động rõ; còn lại là ticket hoặc dashboard."],
    ["Toil khác việc vận hành thông thường ở đâu?", "Toil là thủ công, lặp, tự động hoá được và không để lại giá trị lâu dài; nó tăng theo quy mô dịch vụ."],
    ["Một sự cố bắn 10 alert thì sửa gì?", "Gom alert theo triệu chứng để tiến về tỉ lệ 1 alert cho 1 sự cố; alert lặp làm người trực mệt và dễ bỏ sót page thật."],
  ],
});
