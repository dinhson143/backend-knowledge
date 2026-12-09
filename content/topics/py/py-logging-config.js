// Khối code (D13) đã chạy bằng `python -I -X utf8` trên CPython 3.14.6 (Windows); output lấy từ lần chạy đó.
// Ranh giới: level nghĩa là gì, log JSON, QueueHandler, lazy formatting ở structured-logging (nhánh ops).
// Bài này chỉ dạy cây logger và cấu hình của module `logging`: vì sao log mất hoặc in hai lần.
BK.topic({
  id: "py-logging-config",
  track: "py",
  section: "py-backend",
  title: "logging: Logger Tree & dictConfig",
  goal: "Cấu hình logging cho service Python và sửa log bị mất, log in hai lần hoặc sai level",
  tldr: {
    t: "Logger xếp thành **cây theo tên có dấu chấm**: `app.db` là con của `app`. Record **đi lên cây** tới handler của mọi tổ tiên. Ứng dụng gắn handler ở root; thư viện chỉ gắn `NullHandler`.",
    why: "Logger con chuyển record lên handler của logger tổ tiên, nên chỉ cần cấu hình handler ở logger cấp cao (https://docs.python.org/3/howto/logging.html). Đặt tên bằng `logging.getLogger(__name__)` để cây logger khớp cây package.",
  },
  story: {
    problem: "Sau khi gọi `dictConfig`, log của một thư viện biến mất, còn log của module khác in hai lần.",
    idea: "Hiểu cây logger: config mặc định tắt logger có sẵn, và handler gắn ở hai tầng cùng nhận một record.",
    tradeoff: "Cấu hình tập trung ở gốc dễ quản lý nhưng tắt bớt log ồn của một nhánh phải đặt level riêng.",
  },
  diagrams: [
    {
      src: "content/svg/py-logging-config-logger-tree.svg",
      caption: "Record từ app.db chỉ bị kiểm level ở logger phát ra rồi đi qua handler của app và root: gắn handler ở cả hai tầng là in hai lần.",
      source: "https://docs.python.org/3/library/logging.html#logging.Logger.propagate",
    },
  ],
  table: {
    head: ["Triệu chứng", "Nguyên nhân", "Sửa"],
    rows: [
      {
        cells: ["Log in hai lần", "Handler gắn ở cả logger con và tổ tiên", "Chỉ gắn handler ở root, hoặc đặt `propagate = False`"],
        why: "Record được xử lý bởi handler của logger phát ra rồi tiếp tục lên handler của tổ tiên, trừ khi gặp `propagate` false (https://docs.python.org/3/howto/logging.html).",
      },
      {
        cells: ["Log mất sau `dictConfig`", "`disable_existing_loggers` mặc định `True`", "Đặt `\"disable_existing_loggers\": False`"],
        why: "Logger đã tồn tại lúc cấu hình bị tắt, trừ khi nó hoặc tổ tiên được nêu tên trong config (https://docs.python.org/3/library/logging.config.html). Logger tạo lúc import module, trước config, hay dính.",
      },
      {
        cells: ["`basicConfig` không có tác dụng", "Root đã có handler", "`basicConfig(..., force=True)`"],
        why: "`basicConfig` không làm gì nếu root đã có handler; `force=True` (từ 3.8) gỡ và đóng handler cũ trước (https://docs.python.org/3/library/logging.html).",
      },
      {
        cells: ["Chỉ thấy WARNING trở lên", "Chưa cấu hình, root mặc định WARNING", "Đặt level cho root hoặc logger của app"],
        why: "Không có handler nào thì record đi tới handler `lastResort`, ghi message trần ra `sys.stderr` với level `WARNING` (https://docs.python.org/3/howto/logging.html).",
      },
    ],
  },
  points: [
    {
      t: "**Effective level** — logger không đặt level thì dùng level của tổ tiên gần nhất có đặt.",
      why: "Logger chưa đặt level có `level` bằng 0 (`NOTSET`, xem output `0 20` bên dưới); `getEffectiveLevel()` tra lên cây tới logger có level rõ ràng, root luôn có level, mặc định `WARNING` (https://docs.python.org/3/howto/logging.html).",
    },
    {
      t: "**Hai cửa lọc theo level** — logger lọc trước khi chuyển record cho handler, rồi từng handler lọc lại theo level của nó.",
      why: "Một handler file ghi DEBUG và một handler console chỉ ghi WARNING có thể dùng chung một logger (https://docs.python.org/3/howto/logging.html). Logger chặn ở INFO thì handler DEBUG cũng không nhận được record DEBUG.",
    },
    {
      t: "**Thư viện chỉ gắn `NullHandler`** — không gắn handler khác, không log vào root logger.",
      why: "Handler là quyền của ứng dụng dùng thư viện (https://docs.python.org/3/howto/logging.html). `NullHandler` chặn handler `lastResort` in ra stderr khi ứng dụng chưa cấu hình logging.",
    },
    {
      t: "**`dictConfig` cấu hình một lần lúc khởi động**; dict bắt buộc có `\"version\": 1`.",
      why: "Giá trị hợp lệ duy nhất hiện tại của `version` là 1 (https://docs.python.org/3/library/logging.config.html).",
    },
    {
      t: "**`logger.exception()` trong `except`** ghi level ERROR kèm traceback.",
      why: "Method này thêm exception info vào record và chỉ nên gọi trong exception handler (https://docs.python.org/3/library/logging.html).",
    },
    {
      t: "**Helper ghi log đặt `stacklevel=2`** để dòng log trỏ tới chỗ gọi helper.",
      why: "`stacklevel` (từ 3.8) bỏ qua số frame tương ứng khi lấy tên hàm và số dòng cho `LogRecord` (https://docs.python.org/3/library/logging.html).",
    },
  ],
  sections: [
    {
      title: "Một record đi lên cây logger",
      intro: "Bốn bước theo các số trên sơ đồ, với `getLogger(\"app.db\").info(...)` khi cả `app` và root đều có handler.",
      flow: true,
      points: [
        {
          t: "**Logger phát ra kiểm level** — `app.db` không đặt level nên dùng level hiệu lực của `app`; INFO qua thì tạo `LogRecord`.",
          why: "Level hiệu lực quyết định record có được chuyển cho handler hay không (https://docs.python.org/3/howto/logging.html). Đây là cửa lọc level duy nhất ở phía logger.",
        },
        {
          t: "**Đi lên logger cha** — `app.db` không có handler nên record chuyển lên `app`.",
          why: "Docs: record được chuyển thẳng tới handler của logger tổ tiên, không xét level hay filter của các logger tổ tiên đó (https://docs.python.org/3/library/logging.html#logging.Logger.propagate).",
        },
        {
          t: "**Handler của `app` in lần một** — handler lọc theo level riêng của nó rồi ghi ra stdout.",
          why: "Logger và handler là hai cửa lọc khác nhau: handler console có thể chỉ nhận WARNING dù logger cho qua INFO (https://docs.python.org/3/howto/logging.html).",
        },
        {
          t: "**`propagate` vẫn `True` nên lên root** — root đặt WARNING vẫn không chặn, handler của root in lần hai.",
          why: "Record đi tiếp tới handler của mọi tổ tiên tới khi gặp logger có `propagate` false (https://docs.python.org/3/howto/logging.html). Sửa: chỉ gắn handler ở root, hoặc `propagate = False` ở `app`.",
        },
      ],
    },
    {
      title: "Log mất, log in hai lần, basicConfig không chạy",
      code: {
        lang: "python",
        lines: [
          "import logging",
          "import logging.config",
          "import sys",
          "",
          ["lib = logging.getLogger(\"lib\")", "Giả lập thư viện: logger tạo lúc import."],
          "lib.addHandler(logging.NullHandler())",
          "db = logging.getLogger(\"app.db\")",
          "",
          "logging.config.dictConfig({",
          ["    \"version\": 1,", "Không ghi `disable_existing_loggers` thì mặc định `True`."],
          "    \"formatters\": {\"plain\": {\"format\": \"%(name)s %(levelname)s %(message)s\"}},",
          "    \"handlers\": {\"out\": {\"class\": \"logging.StreamHandler\",",
          "                         \"stream\": \"ext://sys.stdout\", \"formatter\": \"plain\"}},",
          "    \"loggers\": {\"app\": {\"level\": \"INFO\"}},",
          "    \"root\": {\"level\": \"WARNING\", \"handlers\": [\"out\"]},",
          "})",
          ["db.info(\"query 12 ms\")", "→ `app.db INFO query 12 ms`: tổ tiên `app` có tên trong config."],
          ["lib.warning(\"retrying\")", "Không in gì: `lib` bị tắt."],
          ["print(lib.disabled, db.disabled)", "→ `True False`."],
          ["print(db.level, db.getEffectiveLevel())", "→ `0 20`: level lấy từ `app` (INFO)."],
          "",
          "app = logging.getLogger(\"app\")",
          "app.addHandler(logging.StreamHandler(sys.stdout))",
          ["db.warning(\"slow query\")", "→ hai dòng: handler của `app` rồi handler của root."],
          "app.propagate = False",
          ["db.warning(\"slow query\")", "→ một dòng: record dừng ở `app`."],
          "",
          "logging.basicConfig(level=logging.DEBUG)",
          ["print(logging.getLogger().level)", "→ `30`: root đã có handler nên `basicConfig` bỏ qua."],
          "logging.basicConfig(level=logging.DEBUG, force=True)",
          ["print(logging.getLogger().level)", "→ `10`."],
        ],
      },
    },
  ],
  cards: [
    ["Vì sao `getLogger(__name__)`?", "Tên logger theo cây package, nên đặt level hay handler cho cả một package bằng tên tổ tiên."],
    ["Thư viện nên cấu hình logging thế nào?", "Chỉ gắn `NullHandler` vào logger cấp cao của thư viện; ứng dụng quyết định handler."],
    ["Một record đi qua những handler nào?", "Handler của logger phát ra rồi handler của từng tổ tiên, tới khi gặp `propagate = False`."],
  ],
});
