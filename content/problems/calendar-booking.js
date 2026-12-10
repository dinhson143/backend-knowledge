BK.problem({
  id: "calendar-booking",
  level: 2,
  title: "Lịch và đặt hẹn (Calendar, Calendly)",
  summary: "Lưu sự kiện lặp qua nhiều múi giờ, tìm khung rảnh chung, cho khách đặt hẹn không trùng và nhắc đúng giờ.",
  topics: ["pattern-contention", "job-scheduling", "idempotency", "notification-system", "db-locking", "dsa-intervals", "code-time-zones"],
  fr: [
    "Tạo, sửa, xoá sự kiện; sự kiện lặp theo quy tắc (hằng tuần, ngày làm việc) và sửa riêng một lần lặp",
    "Xem lịch theo ngày, tuần, tháng ở múi giờ của người xem",
    "Tìm khung rảnh chung của nhiều người trong một khoảng thời gian",
    "Trang đặt hẹn công khai: khách chọn khung trống, hệ thống tạo sự kiện cho cả hai bên",
    "Nhắc trước giờ bắt đầu qua push hoặc email, mỗi sự kiện vài mốc nhắc",
  ],
  nfr: [
    {
      t: "Không bao giờ có hai lịch hẹn chồng nhau trên cùng một host",
      why: "Hai khách cùng thấy khung 10:00 trống và cùng bấm đặt. Đặt trùng làm hỏng niềm tin vào trang đặt hẹn, nên chỗ ghi phải strong consistency, còn trang xem khung trống được phép cũ vài giây.",
    },
    {
      t: "Giờ địa phương đúng qua DST và khi luật múi giờ đổi",
      why: "Cuộc họp 9:00 hằng tuần ở New York phải vẫn là 9:00 sau khi đổi giờ mùa hè. Lưu sai một lần thì cả chuỗi lệch một giờ cho mọi người tham dự.",
    },
    {
      t: "Nhắc đúng giờ trong vài giây, không nhắc trùng, không bỏ sót",
      why: "Nhắc trễ 5 phút với mốc nhắc 10 phút là mất nửa giá trị. Khó ở chỗ nhắc dồn vào phút trước giờ tròn (8:50, 9:50), nên đỉnh có thể gấp hơn chục lần trung bình.",
    },
    {
      t: "Đọc lịch nhiều hơn ghi hàng chục lần, p99 xem tuần dưới 200 ms",
      why: "Người dùng mở lịch nhiều lần mỗi ngày nhưng ít khi tạo sự kiện. Ở đỉnh khoảng 12.000 lượt xem/s, đường đọc không thể expand (tính ra từng lần lặp) quy tắc lặp từ đầu mỗi lần xem.",
    },
  ],
  capacity: "Giả định 100 triệu user, 20 triệu DAU. Đọc: 20 triệu × 10 lần xem/ngày = 200 triệu/ngày ≈ 2.300/s, peak ×5 ≈ 12.000/s. Ghi: 20 triệu × 2 sự kiện/ngày = 40 triệu/ngày ≈ 460/s. Nhắc: 100 triệu × 2 nhắc/ngày = 200 triệu/ngày ≈ 2.300/s trung bình, nhưng nếu 1% dồn vào một phút trước giờ tròn thì 2 triệu / 60 s ≈ 33.000/s. Lưu trữ: 100 triệu × 200 series × 1 KB ≈ 20 TB; một sự kiện hằng tuần expand trước 1 năm thành 52 instance, nên chỉ materialize trong cửa sổ có hạn.",
  entities: [
    "Calendar (owner, time_zone)",
    "EventSeries (rrule, dtstart local, tzid, duration, version)",
    "EventException (series_id, original_start, override | cancelled)",
    "EventInstance (series_id, start_utc, end_utc) trong cửa sổ materialize",
    "Booking (host_id, during tstzrange, guest, idempotency_key)",
    "ReminderJob (instance_id, offset, due_at, status, version)",
  ],
  api: [
    "POST /events { title, start: { local, tzid }, durationMin, rrule?, reminders[] } → 201 { eventId }",
    "PATCH /events/{id}?scope=one|following|all&originalStart=… → 200",
    "GET /calendars/{id}/events?from&to&tz → instance đã expand",
    "POST /freebusy { users[], from, to } → { busy: { userId: [ { start, end } ] } }",
    "POST /hosts/{id}/bookings { start, guest } + header Idempotency-Key → 201 | 409 (khung vừa bị đặt)",
  ],
  hldWhy: [
    "**Calendar DB** lưu series bằng RRULE kèm giờ địa phương và tên múi giờ IANA, còn ngoại lệ lưu theo thời điểm gốc của lần lặp.",
    "**Instance index** materialize các lần lặp sang UTC trong cửa sổ có hạn để xem lịch, free/busy và nhắc không phải expand lại.",
    "**Booking API** ghi booking dưới **exclusion constraint** trên khoảng thời gian, nên hai khách tranh một khung thì DB chặn người thứ hai.",
    "**Outbox** ghi cùng transaction với sự kiện để job nhắc và instance index luôn theo kịp sự kiện đã bền.",
    "**Reminder scheduler** claim job đến hạn bằng `SKIP LOCKED` rồi đẩy sang queue cho Notification service gửi.",
  ],
  hld: {
    id: "hld-calendar-booking",
    title: "HLD — Lịch và đặt hẹn",
    h: 400,
    scenario: "Khách xem khung rảnh, đặt hẹn qua Booking API; DB chặn trùng, outbox sinh job nhắc gửi trước giờ.",
    context: "Đọc khung rảnh đi qua instance index đã ở UTC. Chỗ ghi booking là nơi duy nhất cần strong consistency. Để ý ô Reminder đổi trạng thái khi sự kiện bị dời giờ.",
    nodes: [
      { id: "guest", x: 70, y: 80, label: "Khách", s: "trang đặt hẹn" },
      { id: "api", x: 290, y: 80, label: "Booking API", w: 140 },
      { id: "idx", x: 290, y: 220, label: "Instance index", s: "UTC, 1 năm", w: 140 },
      { id: "db", x: 530, y: 80, label: "Calendar DB", s: "series · booking", w: 150 },
      { id: "sched", x: 530, y: 220, label: "Reminder scheduler", s: "trống", w: 150 },
      { id: "queue", x: 530, y: 340, label: "Queue", w: 140 },
      { id: "notif", x: 710, y: 340, label: "Notification service", w: 160 },
    ],
    links: [
      ["guest", "api"],
      ["api", "idx"],
      ["api", "db"],
      ["db", "idx"],
      ["db", "sched"],
      ["sched", "queue"],
      ["queue", "notif"],
    ],
    variants: [
      {
        name: "Khách đặt một hẹn",
        steps: [
          {
            note: "Khách mở trang: API lấy **busy** từ instance index rồi trừ khỏi giờ làm việc của host.",
            msgs: [
              ["guest", "api", "GET slots tuần này"],
              ["api", "idx", "busy host-7 [from, to)"],
              ["idx", "api", "[9:00–10:00), [14:00–15:00) UTC", "ok"],
              ["api", "guest", "khung trống, hiển thị theo múi giờ khách", "ok"],
            ],
            lesson: "Mọi phép tính khoảng làm ở UTC; múi giờ chỉ dùng lúc đọc quy tắc và lúc hiển thị.",
            detail: "Giờ làm việc của host (9:00–17:00 giờ địa phương) đổi sang UTC theo từng ngày vì offset đổi qua DST. Busy được merge rồi trừ khỏi giờ làm việc; khoảng nửa mở `[)` giữ hai hẹn liền nhau không bị coi là chồng.",
          },
          {
            note: "Khách chọn 10:00: Booking API **INSERT booking + sự kiện + outbox** trong một transaction.",
            msgs: [
              ["guest", "api", "POST booking 10:00 · Idempotency-Key k1"],
              ["api", "db", "INSERT during [10:00, 10:30)", "ok"],
              ["api", "guest", "201 bookingId", "ok"],
            ],
            set: { db: "booking 10:00 + outbox" },
            detail: "Exclusion constraint kiểm không chồng lấn ngay trong DB. Idempotency key lưu cùng booking nên khách gửi lại sau timeout nhận lại đúng kết quả cũ.",
          },
          {
            note: "Outbox đẩy sang index và scheduler: **job nhắc** có `due_at = start − 10 phút` ở UTC.",
            msgs: [
              ["db", "idx", "instance mới", "ok"],
              ["db", "sched", "tạo job nhắc v1", "ok"],
            ],
            set: { sched: "job 9:50 v1" },
            detail: "Job nhắc sinh từ instance đã ở UTC nên không phải tính lại múi giờ lúc gửi. Instance index cập nhật sau commit, nên khung rảnh có thể cũ vài giây; DB vẫn chặn trùng.",
          },
        ],
      },
      {
        name: "Hai khách tranh một khung",
        steps: [
          {
            note: "Khách A và B cùng thấy **10:00 trống** vì cả hai đọc trước khi ai kịp ghi.",
            msgs: [
              ["guest", "api", "A: POST 10:00"],
              ["guest", "api", "B: POST 10:00"],
            ],
            detail: "Kiểm khung trống ở bước đọc rồi mới ghi là check-then-act: giữa hai bước, người khác có thể đã ghi.",
          },
          {
            note: "A commit trước; insert của B **vi phạm exclusion constraint** và nhận 409.",
            msgs: [
              ["api", "db", "A: INSERT [10:00, 10:30)", "ok"],
              ["api", "db", "B: INSERT [10:00, 10:30)", "err"],
              ["api", "guest", "B: 409, gợi ý 10:30", "warn"],
            ],
            set: { db: "booking A 10:00" },
            bad: ["guest"],
            lesson: "Để DB chặn trùng bằng ràng buộc, không tin kết quả đọc trước đó.",
            detail: "PostgreSQL kiểm `EXCLUDE USING gist (host_id WITH =, during WITH &&)` cho cả transaction chạy song song, nên không cần lock tay. Lỗi trả về là xung đột rõ ràng, map thành 409.",
          },
          {
            note: "A bị timeout và gửi lại với **cùng Idempotency-Key**: nhận lại booking cũ.",
            msgs: [
              ["guest", "api", "A: POST lại · k1"],
              ["api", "db", "tìm theo key k1", "ok"],
              ["api", "guest", "201 cùng bookingId", "ok"],
            ],
            detail: "Không có key thì lần gửi lại vi phạm chính booking của A và trả 409 khó hiểu. Key cho phép phân biệt gửi lại với đặt mới.",
          },
        ],
      },
      {
        name: "Nhắc khi sự kiện bị dời",
        steps: [
          {
            note: "Host dời hẹn sang 11:00: sự kiện lên **v2**, outbox sinh job mới.",
            msgs: [
              ["api", "db", "UPDATE event v2 11:00 + outbox", "ok"],
              ["db", "sched", "job 10:50 v2", "ok"],
            ],
            set: { sched: "job 9:50 v1 · job 10:50 v2" },
            detail: "Không cần tìm và xoá job cũ ngay; job cũ sẽ tự bị bỏ khi kiểm version lúc gửi.",
          },
          {
            note: "9:50: scheduler claim job v1, **so version** thấy cũ nên bỏ.",
            msgs: [
              ["sched", "db", "claim job đến hạn · SKIP LOCKED"],
              ["db", "sched", "event đang ở v2", "warn"],
            ],
            set: { sched: "v1 bỏ · job 10:50 v2" },
            detail: "Nhiều scheduler chạy song song mà không claim trùng vì `SKIP LOCKED` bỏ qua dòng đã bị khoá. Kiểm version chặn nhắc theo giờ cũ.",
          },
          {
            note: "10:50: job v2 qua queue, Notification service gửi và **đánh dấu đã gửi theo key**.",
            msgs: [
              ["sched", "queue", "reminder (instance, offset, v2)", "ok"],
              ["queue", "notif", "deliver", "ok"],
            ],
            set: { sched: "v2 đã gửi" },
            good: ["notif"],
            lesson: "Queue giao at-least-once, nên dedupe theo (instance, offset, version) trước khi gửi.",
            detail: "Worker chết sau khi gửi mà chưa ack thì message được giao lại. Bản ghi đã gửi theo key chặn nhắc lần hai.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Lưu sự kiện lặp vô hạn thế nào?",
      bad: "Tạo sẵn mọi lần lặp thành dòng riêng.",
      good: "Chỉ lưu RRULE, expand mỗi lần đọc.",
      great: "Series RRULE, ngoại lệ theo thời điểm gốc, materialize instance trong cửa sổ trượt.",
      why: {
        bad: "Sự kiện không có ngày kết thúc thì không tạo hết được. Sửa cả chuỗi phải cập nhật hàng nghìn dòng, và một lần lặp bị sửa riêng dễ bị ghi đè.",
        good: "Lưu gọn và sửa chuỗi chỉ đổi một dòng, nhưng free/busy và nhắc phải expand mọi series của mọi người mỗi lần hỏi. Truy vấn \"ai bận lúc 10:00\" không dùng index được.",
        great: "Sửa chuỗi vẫn chỉ đổi một dòng series, còn xem lịch, free/busy và nhắc là truy vấn khoảng có index trên instance; cửa sổ có hạn giữ số dòng không phình vô hạn. RFC 5545 tách RRULE, EXDATE và RECURRENCE-ID: ngoại lệ gắn với thời điểm gốc nên vẫn nhận ra khi bị dời (https://www.rfc-editor.org/rfc/rfc5545); Google Calendar dùng `recurringEventId` và `originalStartTime` cho cùng ý (https://developers.google.com/workspace/calendar/api/guides/recurringevents). Sửa \"từ lần này trở đi\" thì cắt series cũ bằng UNTIL rồi tạo series mới, hoặc dùng `RANGE=THISANDFUTURE` trên RECURRENCE-ID.",
      },
    },
    {
      q: "DST và múi giờ làm lệch giờ họp?",
      bad: "Đổi mọi thứ sang UTC khi lưu.",
      good: "Lưu UTC kèm offset lúc tạo.",
      great: "Series lưu giờ địa phương + tên múi giờ IANA; instance tính ra UTC.",
      why: {
        bad: "Họp 9:00 New York mùa đông là 14:00 UTC. Lưu cố định 14:00 UTC thì sau khi sang giờ mùa hè (UTC−4) lần lặp hiện thành 10:00 giờ địa phương.",
        good: "Offset là của một thời điểm, không phải của cả chuỗi; offset −05:00 không cho biết khi nào đổi sang −04:00. Luật múi giờ do chính phủ đổi thì offset đã lưu sai mãi.",
        great: "Google Calendar bắt buộc `timeZone` dạng tên IANA cho sự kiện lặp và expand theo múi giờ đó (https://developers.google.com/workspace/calendar/api/v3/reference/events). Giờ không tồn tại khi đổi giờ thì RFC 5545 dùng offset trước khoảng trống; tzdata được phát hành lại khi luật đổi (https://www.iana.org/time-zones), nên cập nhật xong phải tính lại instance tương lai. Xem Date, Time & Time Zone.",
      },
    },
    {
      q: "Tìm khung rảnh chung của 10 người thế nào?",
      bad: "Tải toàn bộ sự kiện của từng người rồi so ở client.",
      good: "Lấy busy của từng người, gộp bằng merge intervals.",
      great: "Free/busy chỉ trả khoảng bận từ instance index, gọi song song, giới hạn số lịch.",
      why: {
        bad: "Lộ tiêu đề và người tham dự của lịch người khác, và phải expand series ở client. Dữ liệu tải về lớn hơn nhiều so với thứ cần là các khoảng bận.",
        good: "Sort các khoảng bận theo start rồi quét một lượt là O(n log n); khoảng trống giữa hai khoảng đã gộp là khung rảnh. Vẫn cần nguồn busy đã expand sẵn, nếu không mỗi lần hỏi phải đọc RRULE của cả nhóm.",
        great: "API freebusy của Google chỉ trả `start`, `end` và giới hạn 50 lịch mỗi lần (https://developers.google.com/workspace/calendar/api/v3/reference/freebusy/query). Trả busy thay vì sự kiện giữ riêng tư; giờ làm việc mỗi người đổi sang UTC theo múi giờ riêng rồi mới giao với khung rảnh. Xem Intervals.",
      },
    },
    {
      q: "Hai khách đặt cùng khung thì sao?",
      bad: "Đọc khung trống rồi INSERT.",
      good: "Khoá dòng host bằng `SELECT … FOR UPDATE` trước khi ghi.",
      great: "Exclusion constraint trên `tstzrange` cộng Idempotency-Key.",
      why: {
        bad: "Check-then-act: hai request đều đọc thấy trống trước khi request kia ghi, nên cả hai cùng INSERT thành công.",
        good: "Đúng nhưng mọi booking của một host xếp hàng qua một lock, kể cả khi đặt vào hai khung khác nhau. Quên lock ở một đường ghi khác (sửa sự kiện) là thủng. Xem Database Locking.",
        great: "`EXCLUDE USING gist (host_id WITH =, during WITH &&)` cần `btree_gist` cho cột `=` và chặn mọi chồng lấn, kể cả khung độ dài khác nhau (https://www.postgresql.org/docs/current/rangetypes.html). Khoảng nửa mở `[)` cho hẹn liền nhau không bị coi là trùng. Xem Dealing with Contention.",
      },
    },
  ],
  sims: ["seat", "idem-retry", "outbox"],
  tiers: [
    {
      title: "Lưu lịch và đặt một hẹn",
      angle: "Thiết kế tối thiểu đúng cho một host và vài khách, chưa lo tải.",
      points: [
        {
          t: "Series lưu RRULE, giờ địa phương và tên múi giờ IANA; ngoại lệ lưu theo thời điểm gốc.",
          why: "Lưu theo giờ địa phương giữ cuộc họp 9:00 đúng 9:00 qua DST. Ngoại lệ gắn với thời điểm gốc nên sửa một lần lặp không ảnh hưởng cả chuỗi.",
        },
        {
          t: "Booking ghi dưới exclusion constraint `(host_id =, during &&)`.",
          why: "DB tự chặn chồng lấn cho mọi transaction song song, không cần lock tay. Xem Dealing with Contention.",
        },
        {
          t: "Nhắc là một dòng job có `due_at` ở UTC, worker poll job đến hạn.",
          why: "Bảng job trong cùng DB đủ cho quy mô nhỏ và dễ kiểm. Xem Job Scheduling & Delayed Jobs.",
        },
      ],
    },
    {
      title: "Xem lịch nhanh, nhắc dồn giờ tròn",
      angle: "Tải đọc tăng và nhắc dồn vào cùng một phút, nên đường đọc không thể expand quy tắc lặp nữa.",
      points: [
        {
          t: "Materialize instance sang UTC trong cửa sổ trượt, ví dụ 1 năm tới.",
          why: "Xem tuần, free/busy và nhắc đều là truy vấn khoảng trên `start_utc`, dùng được index. Job nền gia hạn cửa sổ dần dần thay vì expand vô hạn.",
        },
        {
          t: "Cache khung rảnh theo host và tuần, xoá khi sự kiện của host đổi version.",
          why: "Trang đặt hẹn được xem nhiều hơn được đặt. Cache cũ chỉ làm khách thấy khung đã mất, vì DB vẫn chặn trùng lúc ghi.",
        },
        {
          t: "Scheduler nạp trước job của vài phút tới vào queue chia partition theo user.",
          why: "Theo giả định capacity, khoảng 33.000 nhắc/s ở giờ tròn không thể đợi poll DB đúng giây đó. Nạp trước rải tải đọc DB ra vài phút, worker scale theo partition.",
        },
      ],
    },
    {
      title: "Không trùng, không mất, không nhắc hai lần",
      angle: "Giờ hỏi điều gì xảy ra khi request được gửi lại, worker chết hay sự kiện đổi giữa chừng.",
      points: [
        {
          t: "Booking nhận Idempotency-Key, lưu cùng dòng booking.",
          why: "Khách timeout và bấm lại sẽ nhận lại đúng booking cũ thay vì 409 hoặc hẹn thứ hai. Xem Idempotency.",
        },
        {
          t: "Outbox cùng transaction với sự kiện; job nhắc và instance sinh từ outbox.",
          why: "Crash sau commit mà chưa tạo job thì relay còn bản ghi để làm lại, nên không có sự kiện nào thiếu nhắc.",
        },
        {
          t: "Claim job bằng `FOR UPDATE SKIP LOCKED` kèm lease; job quá lease được claim lại.",
          why: "Nhiều scheduler chạy song song không lấy trùng dòng (https://www.postgresql.org/docs/current/sql-select.html#SQL-FOR-UPDATE-SHARE). Lease hết hạn cho phép job của scheduler đã chết được chạy tiếp.",
        },
        {
          t: "Gửi nhắc dedupe theo `(instance, offset, version)`; version cũ thì bỏ.",
          why: "Queue giao at-least-once nên cùng job có thể tới hai lần. Version chặn nhắc theo giờ cũ sau khi sự kiện bị dời.",
        },
      ],
    },
    {
      title: "Riêng tư lịch và quan sát nhắc trễ",
      angle: "Từ đúng và bền sang không lộ lịch người khác và biết ngay khi nhắc trễ.",
      points: [
        {
          t: "Free/busy chỉ trả khoảng bận; chi tiết sự kiện cần quyền xem lịch.",
          why: "Trang đặt hẹn công khai mà trả tiêu đề sự kiện là lộ lịch riêng của host cho bất kỳ ai có link.",
        },
        {
          t: "Rate limit trang đặt hẹn theo IP và email khách.",
          why: "Bot có thể đặt kín mọi khung của host. Giới hạn số booking chưa xác nhận mỗi email hoặc IP giữ khung cho khách thật.",
        },
        {
          t: "Metric độ trễ nhắc `sent_at − due_at` và số job quá hạn chưa gửi.",
          why: "Đây là tín hiệu người dùng cảm nhận trực tiếp. Job quá hạn tăng dần báo scheduler hoặc queue đang kẹt trước khi có phàn nàn.",
        },
        "Runbook cập nhật tzdata: tính lại instance tương lai của các múi giờ bị đổi.",
      ],
    },
    {
      title: "Đồng bộ lịch ngoài, giảm lưu trữ",
      angle: "Hệ thống đã chạy: tích hợp lịch bên ngoài và chi phí tăng theo số series.",
      points: [
        {
          t: "Đồng bộ lịch ngoài bằng incremental sync token thay vì tải lại toàn bộ.",
          why: "Google Calendar API trả `nextSyncToken` để lần sau chỉ lấy phần thay đổi (https://developers.google.com/workspace/calendar/api/guides/sync). Busy từ lịch ngoài đổ vào cùng instance index để trang đặt hẹn không hiện các khung đó là trống.",
        },
        {
          t: "Cửa sổ materialize ngắn cho lịch ít dùng, dài cho lịch có trang đặt hẹn.",
          why: "Số instance là chi phí lưu trữ chính. Lịch không ai hỏi free/busy thì expand khi có người xem là đủ.",
        },
        {
          t: "Shard theo calendar hoặc host; chuyển instance đã qua sang kho lưu trữ rẻ.",
          why: "Booking và exclusion constraint chỉ cần dữ liệu của một host trên một shard. Lịch quá khứ ít được đọc nên không cần nằm trên index nóng.",
        },
      ],
    },
  ],
});
