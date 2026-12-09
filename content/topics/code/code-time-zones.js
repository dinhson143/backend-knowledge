BK.topic({
  id: "code-time-zones",
  track: "code",
  section: "code-clean",
  title: "Date, Time & Time Zone",
  goal: "Lưu, truyền và tính giờ đúng qua time zone, DST và lịch lặp",
  tldr: {
    t: "Mốc **đã xảy ra** lưu dạng instant UTC (điểm thời gian tuyệt đối). Giờ hẹn **tương lai** và lịch lặp lưu giờ local kèm **tên zone IANA** (`Asia/Ho_Chi_Minh`). API truyền RFC 3339 có offset.",
    why: "Đổi giờ tương lai sang UTC là đóng băng luật time zone của hôm nay. tz database của IANA tự ghi rằng dự đoán hiện tại sẽ sai khi chính phủ đổi luật (https://data.iana.org/time-zones/theory.html).",
  },
  story: {
    problem: "Lịch họp 9:00 ở Cairo lưu sẵn dạng UTC; Ai Cập dùng lại DST (giờ mùa hè) và lời nhắc lệch một giờ.",
    idea: "Giữ đúng thông tin người dùng nhập: giờ local cộng tên zone; UTC chỉ là cột suy ra, tính lại được.",
    tradeoff: "Phải cập nhật tz database và chạy lại phép đổi sang UTC mỗi khi luật một zone thay đổi.",
  },
  diagrams: [
    {
      src: "content/svg/code-time-zones-future-event.svg",
      caption: "Lịch họp 09:00 ở Cairo lưu giờ local cộng `Africa/Cairo` nên nhắc đúng giờ khi Ai Cập dùng lại DST; chỉ lưu UTC thì lời nhắc lệch muộn một giờ.",
      source: "https://data.iana.org/time-zones/tzdb/NEWS",
    },
  ],
  table: {
    head: ["Loại thời gian", "Lưu gì", "Lưu sai thì hỏng"],
    rows: [
      {
        cells: ["Mốc đã xảy ra (`created_at`, log)", "Instant UTC: `timestamptz`, `Instant`", "Giờ local không offset không quy được về một instant"],
        why: "PostgreSQL lưu `timestamp with time zone` bên trong dạng UTC và không giữ zone gốc. Kiểu `timestamp without time zone` lặng lẽ bỏ qua offset trong chuỗi nhập (https://www.postgresql.org/docs/current/datatype-datetime.html).",
      },
      {
        cells: ["Giờ hẹn tương lai theo giờ người dùng", "Giờ local cộng tên zone IANA; UTC là cột suy ra", "Luật zone đổi thì UTC đã lưu trỏ sai giờ"],
        why: "Jon Skeet chỉ ra UTC tính trước cho sự kiện tương lai đóng băng luật hiện hành; giữ giờ local và zone ID, coi UTC là dữ liệu suy ra (https://codeblog.jonskeet.uk/2019/03/27/storing-utc-is-not-a-silver-bullet/). Ai Cập dùng lại DST từ năm 2023 (tzdb 2023a, https://data.iana.org/time-zones/tzdb/NEWS).",
      },
      {
        cells: ["Ngày thuần (sinh nhật, hạn theo ngày)", "Kiểu `date`, không kèm giờ hay zone", "Lưu thành 00:00 UTC thì zone âm hiện lùi một ngày"],
        why: "`2026-01-10T00:00Z` đổi sang `America/New_York` (UTC-5) là 19:00 ngày 9. Ngày thuần không phải một instant nên không có gì để quy về UTC.",
      },
      {
        cells: ["Lịch lặp (9:00 mỗi sáng)", "Biểu thức lịch cộng tên zone IANA", "Cron theo UTC lệch một giờ nửa năm ở zone có DST"],
        why: "EventBridge Scheduler đánh giá cron theo zone khai báo và tự chỉnh theo DST của zone đó; lịch theo UTC không được chỉnh (https://docs.aws.amazon.com/scheduler/latest/UserGuide/schedule-types.html).",
      },
      ["Khoảng thời gian (timeout, TTL)", "Duration, đo bằng monotonic clock", "Đo bằng wall clock thì sai khi NTP chỉnh giờ"],
    ],
  },
  sections: [
    {
      title: "Lưu một giờ hẹn tương lai",
      intro: "Người dùng ở Cairo đặt họp 09:00 ngày 10/7/2023, trước khi Ai Cập công bố dùng lại DST.",
      flow: true,
      points: [
        {
          t: "**Lưu thứ người dùng nhập** — giờ local `2023-07-10 09:00` cộng tên zone `Africa/Cairo`.",
          why: "Giờ local và tên zone là nguồn sự thật, vì chúng không đổi khi luật đổi. Offset hay viết tắt chỉ đúng cho một thời điểm, không mang luật tương lai của zone (https://data.iana.org/time-zones/theory.html).",
        },
        {
          t: "**Suy ra cột UTC** — đổi local cộng zone sang UTC theo tz database đang cài, dùng cho truy vấn và scheduler.",
          why: "Scheduler và truy vấn theo khoảng cần một instant để so sánh. Cột này là dữ liệu suy ra, nên được phép tính lại (https://codeblog.jonskeet.uk/2019/03/27/storing-utc-is-not-a-silver-bullet/).",
        },
        {
          t: "**Luật zone đổi** — tzdb 2023a ghi Ai Cập dùng DST từ thứ Sáu cuối tháng 4 tới thứ Năm cuối tháng 10.",
          why: "Bản cập nhật tzdb có khi ra chỉ vài ngày trước khi luật có hiệu lực (https://data.iana.org/time-zones/tzdb/NEWS). Hệ thống chưa cập nhật tzdb thì vẫn tính theo luật cũ.",
        },
        {
          t: "**Tính lại UTC** — job đọc local cộng zone của mọi lịch tương lai ở zone vừa đổi và ghi lại cột UTC.",
          why: "Chỉ làm được vì giờ local và zone còn trong bảng. Lịch chỉ lưu UTC thì không biết người dùng muốn 09:00 hay muốn đúng instant cũ.",
        },
        {
          t: "**Nhắc đúng giờ** — lời nhắc bắn theo UTC mới, vẫn là 09:00 giờ Cairo.",
          why: "Giữ UTC cũ thì instant đó rơi vào giờ mùa hè, hiện thành 10:00 giờ Cairo: lời nhắc lệch muộn một giờ.",
        },
      ],
    },
    {
      title: "Giờ không tồn tại và giờ lặp",
      intro: "Cùng lịch 02:30 mỗi ngày ở zone có DST, mỗi hệ thống xử lý ngày đổi giờ theo cách riêng.",
      table: {
        head: ["Hệ thống", "Giờ bị bỏ qua (spring forward)", "Giờ lặp (fall back)"],
        rows: [
          {
            cells: ["cronie (cron trên Linux)", "Chạy ngay sau khi chuyển giờ", "Không chạy lần hai"],
            why: "Chỉ áp cho thay đổi dưới ba giờ, với job chạy giờ cố định hoặc chu kỳ trên một giờ; job dày hơn chạy bình thường (https://man7.org/linux/man-pages/man8/cron.8.html).",
          },
          {
            cells: ["EventBridge Scheduler", "Bỏ lần chạy hôm đó", "Chạy một lần, ở 02:30 sau khi lùi giờ"],
            why: "Với `rate(1 days)`, một ngày là đúng 24 giờ, kể cả hôm chỉ có 23 hoặc 25 giờ (https://docs.aws.amazon.com/scheduler/latest/UserGuide/schedule-types.html).",
          },
          {
            cells: ["Java `ZonedDateTime.of`", "Dời muộn thêm đúng độ dài gap: 02:30 thành 03:30", "Chọn offset sớm hơn, thường là giờ mùa hè"],
            why: "`ofLocal` nhận thêm `preferredOffset` để chọn offset trong giờ lặp (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/time/ZonedDateTime.html). Python dùng thuộc tính `fold`: 0 là lần sớm, 1 là lần muộn của cùng giờ local (https://docs.python.org/3/library/datetime.html).",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Offset không phải time zone** — `+02:00` chỉ đúng cho một instant; tính giờ tương lai cần tên zone như `Europe/Paris`.",
          why: "Offset không mang luật DST hay thay đổi sau này. RFC 9557 cho gắn tên zone sau chuỗi RFC 3339, ví dụ `...-08:00[America/Los_Angeles]` (https://www.rfc-editor.org/rfc/rfc9557).",
        },
        {
          t: "**Không lưu viết tắt** như CST, IST — dùng tên IANA dạng `Area/Location`.",
          why: "tz database ghi CST ở Trung Quốc khác ở Bắc Mỹ, còn IST có thể là Ấn Độ, Ireland hoặc Israel (https://data.iana.org/time-zones/theory.html).",
        },
        {
          t: "**Parse chặt chuỗi giờ ở biên** — từ chối chuỗi thiếu offset, phát ra dạng `2026-03-29T01:30:00Z` chữ hoa.",
          why: "RFC 3339 là profile của ISO 8601, cho phép `t`, `z` chữ thường và dấu cách thay `T` tuỳ ứng dụng, nhưng khuyên bên phát dùng chữ hoa (https://www.rfc-editor.org/rfc/rfc3339). Chuỗi thiếu offset là giờ local không rõ zone.",
        },
        {
          t: "**tz database là dependency** — cập nhật nó như thư viện.",
          why: "Luật zone có khi đổi chỉ vài ngày trước khi có hiệu lực. Lebanon dời DST năm 2023: tzdb 2023b ra ngày 23/3 dời ngày bắt đầu DST từ 25/3 sang 20/4, rồi 2023c ngày 28/3 hoàn lại như cũ (https://data.iana.org/time-zones/tzdb/NEWS). Python `zoneinfo` đọc tz của hệ điều hành hoặc gói `tzdata`; Windows không có sẵn (https://docs.python.org/3/library/zoneinfo.html).",
        },
        {
          t: "**Không dùng `datetime.utcnow()`** — nó trả datetime naive; dùng `datetime.now(timezone.utc)`.",
          why: "Datetime naive không tự định vị được trên trục thời gian, nên code khác hiểu nó theo giờ máy. Python đánh dấu `utcnow()` deprecated từ 3.12 (https://docs.python.org/3/library/datetime.html).",
        },
        {
          t: "**Hôm nay theo zone người dùng** — cắt báo cáo theo nửa đêm ở zone của họ, không theo ngày UTC.",
          why: "Ngày UTC của người ở `Asia/Ho_Chi_Minh` bắt đầu lúc 07:00 sáng. PostgreSQL `date_trunc('day', ts, 'Asia/Ho_Chi_Minh')` cắt theo nửa đêm của zone truyền vào (https://www.postgresql.org/docs/current/functions-datetime.html). Ở zone có DST, ngày đổi giờ chỉ dài 23 hoặc 25 giờ (https://docs.aws.amazon.com/scheduler/latest/UserGuide/schedule-types.html).",
        },
        {
          t: "**Đặt zone tường minh cho scheduler** — K8s CronJob không có `.spec.timeZone` thì chạy theo zone của kube-controller-manager.",
          why: "`.spec.timeZone` nhận tên zone hợp lệ như `Etc/UTC`, stable từ v1.27; viết `CRON_TZ=` hay `TZ=` trong `schedule` bị từ chối khi validate (https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/). Xem Job Scheduling & Delayed Jobs.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Test logic giờ bằng clock cố định tại đúng lúc chuyển DST của một zone có tên.",
      why: "Java có `Clock.fixed` và `Clock.offset` cho test (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/time/Clock.html); Go từ 1.25 có `testing/synctest` với đồng hồ giả (https://pkg.go.dev/testing/synctest). Xem Viết code dễ test.",
    },
    {
      t: "Job hằng ngày nên đặt ngoài giờ chuyển DST của zone đó, và chịu được chạy trùng hoặc bị bỏ.",
      why: "Giờ chuyển khác nhau theo zone. Ví dụ ở Mỹ, gồm `America/Los_Angeles`, mùa xuân lúc 02:00 đồng hồ nhảy lên 03:00 (02:00–02:59 không tồn tại), mùa thu lúc 02:00 lùi về 01:00 (01:00–01:59 lặp hai lần) (https://www.nist.gov/pml/time-and-frequency-division/popular-links/daylight-saving-time-dst). EventBridge Scheduler bỏ lượt rơi vào giờ không tồn tại và chỉ chạy một lần ở giờ lặp (https://docs.aws.amazon.com/scheduler/latest/UserGuide/schedule-types.html). Đồng hồ máy và thứ tự sự kiện giữa nhiều máy: xem Clocks & Event Ordering.",
    },
  ],
  cards: [
    ["Lịch hẹn 9:00 tháng sau ở Cairo nên lưu gì?", "Giờ local `09:00` cộng zone `Africa/Cairo`; UTC chỉ là cột suy ra, tính lại khi tz database đổi."],
    ["Cron 02:30 hằng ngày ở zone có DST chạy mấy lần hôm spring forward?", "Tuỳ scheduler: EventBridge bỏ lần đó, cronie chạy ngay sau khi chuyển giờ. Đọc tài liệu, đừng đoán."],
    ["Vì sao `+07:00` không thay được `Asia/Ho_Chi_Minh`?", "Offset chỉ đúng cho một instant; nó không chứa luật DST hay thay đổi tương lai của zone."],
  ],
});
