// Khối code (D13): đã chạy bằng `python -I` trên CPython 3.14.6 (Windows), kết quả khớp chú thích. Windows không có
// tz database nên lúc chạy đã trỏ `zoneinfo.reset_tzpath` vào thư mục dữ liệu của gói `tzdata` 2026.3 có sẵn trên máy.
// Ranh giới: lưu gì (UTC hay giờ local + zone), RFC 3339, DST của scheduler ở code-time-zones. Bài này chỉ dạy API Python.
BK.topic({
  id: "py-datetime-zoneinfo",
  track: "py",
  section: "py-backend",
  title: "datetime, zoneinfo & fold",
  goal: "Tạo datetime aware bằng zoneinfo, tính giờ qua DST và tránh bẫy naive, fold, utcnow",
  needs: ["code-time-zones"],
  tldr: {
    t: "Datetime **aware** có `tzinfo` trả offset, **naive** thì không. Zone dùng `ZoneInfo(\"Area/City\")`, giờ hiện tại dùng `datetime.now(timezone.utc)`. Cộng trừ trong **cùng tzinfo** tính theo giờ đồng hồ.",
    why: "`d` là aware khi `d.utcoffset()` khác `None` (https://docs.python.org/3/library/datetime.html). `zoneinfo` có từ 3.9, dùng tz database của IANA (https://docs.python.org/3/library/zoneinfo.html, https://peps.python.org/pep-0615/). Lưu UTC hay giờ local kèm zone: xem Date, Time & Time Zone.",
  },
  story: {
    problem: "Job nhắc lịch cộng `timedelta(hours=24)` vào giờ New York; hôm đổi DST lời nhắc chạy sau 23 giờ thực.",
    idea: "Hiểu phép tính cùng tzinfo là giờ đồng hồ; cần thời gian trôi thật thì đổi sang UTC rồi mới cộng.",
    tradeoff: "Phải chọn rõ từng chỗ cần giờ đồng hồ hay thời gian trôi; Python không tự đoán.",
  },
  diagrams: [
    {
      src: "content/svg/py-datetime-zoneinfo-dst-timeline.svg",
      caption: "Trên trục UTC: ngày 8/3 cộng 24 giờ cùng ZoneInfo chỉ trôi 23 giờ thực; ngày 1/11 giờ 01:30 xảy ra hai lần, phân biệt bằng fold.",
      source: "https://docs.python.org/3/library/zoneinfo.html",
    },
  ],
  table: {
    head: ["Code", "Kết quả", "Làm đúng"],
    rows: [
      {
        cells: ["`naive == aware`, `naive < aware`", "`False`; phép `<` ném `TypeError`", "Chuẩn hoá về aware ngay ở biên nhận dữ liệu"],
        why: "Naive và aware không bao giờ bằng nhau; so thứ tự giữa chúng ném `TypeError` (https://docs.python.org/3/library/datetime.html). Lỗi chỉ lộ ra lúc chạy, ở nhánh có so sánh.",
      },
      {
        cells: ["`datetime.utcnow()`", "Naive mang giờ UTC, deprecated từ 3.12", "`datetime.now(timezone.utc)`"],
        why: "`utcfromtimestamp()` cũng deprecated từ 3.12, thay bằng `datetime.fromtimestamp(ts, tz=timezone.utc)` (https://docs.python.org/3/library/datetime.html). Giá trị naive bị code khác hiểu là giờ máy.",
      },
      {
        cells: ["`naive.astimezone(tz)`, `naive.timestamp()`", "Coi naive là giờ của máy đang chạy", "Gắn zone trước bằng `replace(tzinfo=...)`"],
        why: "Cả hai hàm giả định naive là system local time (https://docs.python.org/3/library/datetime.html). Cùng code cho kết quả khác nhau giữa laptop và container chạy UTC.",
      },
      {
        cells: ["`dt + timedelta(hours=24)` cùng `ZoneInfo`", "Giữ giờ đồng hồ: qua DST chỉ trôi 23 hoặc 25 giờ", "Cần thời gian trôi thì đổi UTC, cộng, đổi lại"],
        why: "Cộng `timedelta` vào aware datetime không chỉnh múi giờ; offset được tính lại cho giờ mới (https://docs.python.org/3/library/datetime.html). Docs zoneinfo cho ví dụ cộng một ngày giữ 12:00 khi offset đổi từ -07:00 sang -08:00 (https://docs.python.org/3/library/zoneinfo.html).",
      },
      {
        cells: ["`b - a` khi cùng tzinfo", "Bỏ qua offset: ra chênh lệch giờ đồng hồ", "Trừ hai giá trị đã đổi sang UTC"],
        why: "Hai toán hạng cùng `tzinfo` thì `tzinfo` bị bỏ qua và không chỉnh múi giờ; khác `tzinfo` thì mới quy về UTC trước khi trừ (https://docs.python.org/3/library/datetime.html).",
      },
      {
        cells: ["`ZoneInfo(\"Europe/Berlin\")` trên Windows", "`ZoneInfoNotFoundError` khi thiếu gói `tzdata`", "Khai dependency `tzdata` cho project đa nền tảng"],
        why: "ZoneInfo tìm trong `TZPATH` trước rồi mới tới gói `tzdata` trên PyPI; Windows không có tz database của IANA (https://docs.python.org/3/library/zoneinfo.html). `ZoneInfoNotFoundError` là lớp con của `KeyError`.",
      },
    ],
  },
  sections: [
    {
      title: "fold: giờ lặp và giờ không tồn tại",
      points: [
        {
          t: "**`fold=0` là lần sớm, `fold=1` là lần muộn** của cùng giờ đồng hồ trong khoảng lùi giờ.",
          why: "Thuộc tính `fold` có từ 3.6 theo PEP 495 (https://peps.python.org/pep-0495/). Với `ZoneInfo`, `fold=0` dùng offset trước lúc chuyển, `fold=1` dùng offset sau (https://docs.python.org/3/library/zoneinfo.html).",
        },
        {
          t: "**`==` cùng tzinfo bỏ qua `fold`**: hai giá trị cách nhau một giờ thực vẫn `==`; so instant bằng `timestamp()` hoặc đổi UTC.",
          why: "Docs: cùng `tzinfo` thì `tzinfo` và `fold` bị bỏ qua, chỉ so phần giờ đồng hồ (https://docs.python.org/3/library/datetime.html). So khác zone mà offset phụ thuộc `fold` thì luôn ra `False` (https://peps.python.org/pep-0495/). Khối code dưới chạy trên CPython 3.14 cho thấy `a == b` là `True` còn `timestamp()` khác nhau.",
        },
        {
          t: "**Giờ trong gap vẫn tạo được**: giờ không tồn tại như 02:30 ngày đổi giờ mùa xuân vẫn tạo được, đổi qua UTC rồi về thành 03:30.",
          why: "Trong khoảng gap, `fold=0` dùng luật trước lúc chuyển (-05:00), `fold=1` dùng offset sau (https://peps.python.org/pep-0495/). Constructor không ném lỗi, như khối code dưới cho thấy. Nhận giờ người dùng nhập thì tự kiểm bằng cách đổi qua UTC rồi về, so lại giờ đồng hồ (suy luận).",
        },
      ],
      code: {
        lang: "python",
        lines: [
          "import warnings",
          "from datetime import datetime, timedelta, timezone",
          "from zoneinfo import ZoneInfo",
          "",
          "ny = ZoneInfo(\"America/New_York\")",
          "start = datetime(2026, 3, 7, 12, 0, tzinfo=ny)",
          ["print(start + timedelta(hours=24))", "`2026-03-08 12:00:00-04:00`: giờ đồng hồ, thực trôi 23 giờ."],
          "utc = start.astimezone(timezone.utc)",
          ["print((utc + timedelta(hours=24)).astimezone(ny))", "`2026-03-08 13:00:00-04:00`: đúng 24 giờ thực."],
          "end = datetime(2026, 3, 8, 12, 0, tzinfo=ny)",
          ["print(end - start)", "`1 day, 0:00:00`: cùng tzinfo nên bỏ qua offset."],
          ["print(end.astimezone(timezone.utc) - utc)", "`23:00:00`."],
          "",
          ["a = datetime(2026, 11, 1, 1, 30, tzinfo=ny)", "01:30 lặp hai lần ngày lùi giờ."],
          "b = a.replace(fold=1)",
          ["print(a.utcoffset(), b.utcoffset())", "`-1 day, 20:00:00 -1 day, 19:00:00`: -4 giờ và -5 giờ."],
          ["print(a == b, a.timestamp() == b.timestamp())", "`True False`."],
          "",
          ["gap = datetime(2026, 3, 8, 2, 30, tzinfo=ny)", "02:30 không tồn tại hôm đó."],
          ["print(gap.astimezone(timezone.utc).astimezone(ny))", "`2026-03-08 03:30:00-04:00`."],
          "",
          "with warnings.catch_warnings(record=True) as w:",
          "    warnings.simplefilter(\"always\")",
          "    old = datetime.utcnow()",
          ["print(old.tzinfo, w[0].category.__name__)", "`None DeprecationWarning`."],
          ["print(datetime.fromisoformat(\"2026-03-08T07:30:00Z\").astimezone(ny))", "`2026-03-08 03:30:00-04:00`."],
        ],
      },
    },
  ],
  points: [
    {
      t: "**Gắn zone bằng `datetime(..., tzinfo=ZoneInfo(...))` hoặc `replace(tzinfo=...)`**; offset tự đúng theo ngày đó.",
      why: "Datetime tạo theo cách này tương thích với phép tính datetime và xử lý DST mà không cần thêm bước (https://docs.python.org/3/library/zoneinfo.html).",
    },
    {
      t: "**`ZoneInfo(key)` được cache**: gọi hai lần cùng key trả cùng object, nên so sánh và trừ giữa chúng là phép cùng tzinfo.",
      why: "Constructor chính luôn trả object `is` nhau trừ khi gọi `ZoneInfo.clear_cache()`; `ZoneInfo.no_cache()` tạo object mới và docs cảnh báo nó đổi ngữ nghĩa datetime bất ngờ (https://docs.python.org/3/library/zoneinfo.html).",
    },
    {
      t: "**Parse chuỗi có `Z` bằng `datetime.fromisoformat`** từ 3.11; trước đó nó chỉ nhận dạng do `isoformat()` sinh ra.",
      why: "Docs ghi 3.11 mở rộng các định dạng được nhận và cho ví dụ `'2011-11-04T00:05:23Z'` ra `tzinfo=datetime.timezone.utc` (https://docs.python.org/3/library/datetime.html).",
    },
  ],
  cards: [
    ["`dt + timedelta(days=1)` với `ZoneInfo` qua ngày DST có trôi đúng 24 giờ không?", "Không. Cùng tzinfo thì giữ giờ đồng hồ; cần 24 giờ thực thì đổi UTC, cộng, đổi lại."],
    ["Hai datetime 01:30 cùng zone, khác `fold`, so `==` ra gì?", "`True`, vì cùng tzinfo thì bỏ qua `fold`; so instant bằng `timestamp()` hoặc đổi sang UTC."],
    ["Vì sao code dùng `ZoneInfo` chạy được trên Linux mà lỗi trên Windows?", "Windows không có tz database; thiếu gói `tzdata` thì `ZoneInfo` ném `ZoneInfoNotFoundError`."],
  ],
});
