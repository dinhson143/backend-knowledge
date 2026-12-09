BK.sim({
  id: "code-time-zones",
  title: "Lịch hẹn ở Cairo qua lần tz database đổi luật DST",
  topics: ["code-time-zones"],
  scenario: "Tháng 2/2023, người dùng ở Cairo đặt họp 09:00 ngày 10/7/2023; tháng 3, tz database thêm DST cho Ai Cập, xem lời nhắc còn đúng giờ không.",
  context: "**tz database** (tzdb) của IANA ghi luật giờ của từng zone; ứng dụng đổi giờ local sang UTC theo bản tzdb đang cài. Bản 2023a ra ngày 22/3/2023 ghi Ai Cập dùng lại DST (giờ mùa hè) từ thứ Sáu cuối tháng 4 tới thứ Năm cuối tháng 10, nên tháng 7 Cairo là UTC+3 thay vì UTC+2 (https://data.iana.org/time-zones/tzdb/NEWS).",
  h: 310,
  nodes: [
    { id: "user", x: 110, y: 50, label: "Người dùng Cairo", w: 150 },
    { id: "app", x: 400, y: 50, label: "App" },
    { id: "tz", x: 690, y: 50, label: "tz database", w: 150, s: "2022g: Cairo UTC+2" },
    { id: "db", x: 400, y: 245, label: "DB lịch hẹn", w: 150 },
    { id: "sched", x: 690, y: 245, label: "Scheduler", w: 150 },
  ],
  variants: [
    {
      name: "Chỉ lưu UTC",
      steps: [
        {
          note: "Người dùng đặt họp **09:00 ngày 10/7/2023** giờ Cairo; App đổi ngay sang UTC theo tzdb 2022g.",
          msgs: [["user", "app", "họp 09:00 · Cairo"], ["tz", "app", "Cairo UTC+2"]],
          set: { tz: "2022g: 09:00 = 07:00Z" },
          detail: "Bản tzdb mới nhất lúc đó là 2022g (29/11/2022), khi Ai Cập chưa có DST nên Cairo là UTC+2 quanh năm. Phép đổi đúng với luật hôm nay, nhưng là dự đoán cho tháng 7.",
        },
        {
          note: "App chỉ ghi **instant UTC** `2023-07-10T07:00Z` vào DB, bỏ giờ local và tên zone.",
          msgs: [["app", "db", "starts_at = 07:00Z"], ["db", "app", "OK", "ok"]],
          set: { db: "07:00Z · không zone" },
          detail: "Instant là một điểm tuyệt đối trên trục thời gian. Lưu riêng nó thì DB mất ý định gốc: người dùng muốn 09:00 theo giờ Cairo, không phải muốn đúng 07:00Z.",
        },
        {
          note: "tzdb **2023a** ra ngày 22/3/2023: Ai Cập dùng lại DST, tháng 7 Cairo thành **UTC+3**.",
          msgs: [["tz", "app", "2023a: Cairo DST", "warn"]],
          set: { tz: "2023a: tháng 7 UTC+3" },
          detail: "Bản cập nhật ra chưa tới sáu tuần trước khi DST bắt đầu vào thứ Sáu cuối tháng 4 (https://data.iana.org/time-zones/tzdb/NEWS). App cập nhật tzdb, nhưng giá trị trong DB vẫn tính theo luật cũ.",
        },
        {
          note: "App muốn sửa lịch nhưng DB chỉ còn `07:00Z`, không biết đó là 09:00 giờ Cairo.",
          msgs: [["app", "db", "đọc lịch tương lai"], ["db", "app", "07:00Z = 10:00 Cairo?", "warn"]],
          bad: ["db"],
          detail: "Đổi `07:00Z` theo luật mới ra 10:00 giờ Cairo. Thiếu giờ local và tên zone, App không phân biệt được lịch 09:00 bị lệch với một lịch vốn đặt đúng 07:00Z.",
        },
        {
          note: "Scheduler bắn nhắc lúc **07:00Z**, tức **10:00** giờ Cairo: muộn một giờ.",
          msgs: [["db", "sched", "07:00Z"], ["sched", "user", "nhắc lúc 10:00", "err"]],
          set: { sched: "bắn 07:00Z", user: "nhắc muộn 1 giờ" },
          bad: ["user"],
          detail: "UTC tính trước cho sự kiện tương lai đã đóng băng luật zone của tháng 2. Khi luật đổi, mọi lịch hẹn tương lai ở Cairo trong mùa DST đều lệch theo cùng một kiểu (https://codeblog.jonskeet.uk/2019/03/27/storing-utc-is-not-a-silver-bullet/).",
          lesson: "Chỉ lưu UTC cho giờ hẹn tương lai là đóng băng luật zone hiện tại; luật đổi thì lịch lệch mà không còn dữ liệu để sửa.",
        },
      ],
    },
    {
      name: "Lưu giờ local và tên zone",
      steps: [
        {
          note: "Người dùng đặt họp **09:00 ngày 10/7/2023**; App giữ nguyên giờ local và zone `Africa/Cairo`.",
          msgs: [["user", "app", "họp 09:00 · Cairo"], ["tz", "app", "Cairo UTC+2"]],
          set: { tz: "2022g: 09:00 = 07:00Z" },
          detail: "Giờ local và tên zone IANA là thứ người dùng thật sự chọn, nên không đổi khi luật đổi. Theo tzdb 2022g, UTC suy ra là 07:00Z.",
        },
        {
          note: "DB lưu `09:00` + `Africa/Cairo`, kèm cột **UTC suy ra** `07:00Z` và bản tzdb đã dùng.",
          msgs: [["app", "db", "09:00 · Cairo · 07:00Z"], ["db", "app", "OK", "ok"]],
          set: { db: "09:00 Cairo · 07:00Z" },
          detail: "Cột UTC chỉ để sắp xếp và cho Scheduler so sánh. Ghi kèm phiên bản tzdb giúp biết dòng nào cần tính lại và chạy tiếp job sửa nếu nó dừng giữa chừng (https://codeblog.jonskeet.uk/2019/03/27/storing-utc-is-not-a-silver-bullet/).",
        },
        {
          note: "tzdb **2023a** ra ngày 22/3/2023: tháng 7 Cairo thành **UTC+3**.",
          msgs: [["tz", "app", "2023a: Cairo DST", "warn"]],
          set: { tz: "2023a: tháng 7 UTC+3" },
          detail: "tzdb 2023a ghi Ai Cập dùng DST từ thứ Sáu cuối tháng 4 tới thứ Năm cuối tháng 10, bắt đầu từ năm 2023 (https://data.iana.org/time-zones/tzdb/NEWS). Cập nhật tzdb như cập nhật một dependency.",
        },
        {
          note: "Job **tính lại UTC** cho mọi lịch tương lai ở `Africa/Cairo`: 09:00 giờ Cairo giờ là `06:00Z`.",
          msgs: [["app", "db", "đọc local + zone"], ["db", "app", "09:00 · Cairo", "ok"], ["app", "db", "UTC = 06:00Z", "ok"]],
          set: { db: "09:00 Cairo · 06:00Z", tz: "2023a: 09:00 = 06:00Z" },
          good: ["db"],
          detail: "Giờ local và zone còn trong bảng nên phép đổi chạy lại được với luật mới. Giá trị `07:00Z` cũ bỏ đi, không cần chuyển đổi gì thêm.",
        },
        {
          note: "Scheduler bắn nhắc lúc **06:00Z**, tức đúng **09:00** giờ Cairo.",
          msgs: [["db", "sched", "06:00Z"], ["sched", "user", "nhắc lúc 09:00", "ok"]],
          set: { sched: "bắn 06:00Z", user: "nhắc đúng 09:00" },
          good: ["user"],
          detail: "Scheduler vẫn chạy theo UTC, chỉ là UTC giờ được suy ra từ luật đúng. Giờ local có thể rơi vào khoảng không tồn tại hoặc lặp sau khi luật đổi, nên job tính lại cần chọn và test sẵn cách xử lý hai trường hợp đó.",
          lesson: "Giờ hẹn tương lai lưu giờ local cộng tên zone IANA; UTC chỉ là cột suy ra, tính lại mỗi khi tz database đổi luật.",
        },
      ],
    },
  ],
});
