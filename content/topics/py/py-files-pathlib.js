// Khối code (D13) đã chạy bằng `python -I -X utf8` trên CPython 3.14.6 (Windows), chỉ dùng stdlib; output lấy từ lần chạy đó.
// Ranh giới: encoding mặc định ở py-str-bytes; flush, fsync và ghi đè nguyên tử ở io-buffering-fsync;
// kiểm file người dùng tải lên ở sec-file-upload.
BK.topic({
  id: "py-files-pathlib",
  track: "py",
  section: "py-core",
  title: "pathlib, File I/O & shutil",
  goal: "Đọc ghi file bằng pathlib đúng mode, duyệt thư mục và chặn path traversal",
  needs: ["py-str-bytes", "py-context-managers"],
  tldr: {
    t: "Dùng `Path` thay chuỗi: `/` để nối, `read_text`/`write_text` kèm `encoding`, `glob` để duyệt. Mode **`x`** chỉ tạo file chưa có; **`shutil`** copy, move, xoá cả cây; **`tempfile`** tạo file tạm an toàn.",
    why: "`Path` gom các hàm rải rác ở `os`, `os.path`, `glob` vào một object (https://docs.python.org/3/library/pathlib.html). `read_text` và `write_text` nhận cùng `encoding`, `errors`, `newline` như `open()`. `shutil` là lớp thao tác file cấp cao trên `os` (https://docs.python.org/3/library/shutil.html).",
  },
  story: {
    problem: "Script ghép đường dẫn bằng `+ \"/\" +`, mở `\"w\"` đè mất file cũ và nhận tên file `../` từ người dùng.",
    idea: "Mọi đường dẫn là `Path`, chọn mode theo ý định ghi, và kiểm đường dẫn cuối nằm trong thư mục cho phép.",
    tradeoff: "`Path` vẫn chỉ là chuỗi có phương thức: nó không chặn race giữa lúc kiểm và lúc mở file.",
  },
  diagrams: [
    {
      src: "content/svg/py-files-pathlib-safe-path.svg",
      caption: "safe_path nối tên vào base, resolve() ra đường dẫn thật rồi kiểm is_relative_to(base), nên ../conf/app.toml và /etc/passwd đều bị chặn.",
      source: "https://docs.python.org/3/library/pathlib.html",
    },
  ],
  table: {
    head: ["Mode của `open()`", "File đã có", "File chưa có", "Dùng cho"],
    rows: [
      ["`r` (mặc định)", "Đọc từ đầu.", "Ném `FileNotFoundError`.", "Đọc config, input."],
      ["`w`", "Xoá sạch nội dung rồi ghi.", "Tạo mới.", "Ghi lại toàn bộ file."],
      {
        cells: ["`x`", "Ném `FileExistsError`.", "Tạo mới.", "Tạo file một lần, không ghi đè."],
        why: "Docs: `x` là \"exclusive creation\", lỗi nếu file đã tồn tại (https://docs.python.org/3/library/functions.html#open). Kiểm `exists()` rồi mới mở `w` để hở khoảng giữa hai bước cho process khác chen vào.",
      },
      {
        cells: ["`a`", "Ghi nối vào cuối.", "Tạo mới.", "File log, file nối thêm."],
        why: "Docs ghi chú trên một số Unix, mọi lần ghi ở mode `a` đều vào cuối file bất kể vị trí `seek` hiện tại (https://docs.python.org/3/library/functions.html#open).",
      },
      {
        cells: ["Thêm `b` (`rb`, `wb`)", "Đọc ghi `bytes`, không decode.", "Như mode gốc.", "Ảnh, file nén, giao thức nhị phân."],
        why: "Mode nhị phân trả `bytes` không qua decode; mode text trả `str` đã decode bằng `encoding` (https://docs.python.org/3/library/functions.html#open). Xem bytes, struct & memoryview cho phần đọc dữ liệu nhị phân.",
      },
    ],
  },
  sections: [
    {
      title: "Chặn path traversal",
      flow: true,
      points: [
        {
          t: "**Nối tên vào base** — `base / name`; tên tuyệt đối như `/etc/passwd` làm mọi đoạn đứng trước bị bỏ.",
          why: "Docs: nếu đối số của `/` là đường dẫn tuyệt đối thì đường dẫn trước bị bỏ, như `os.path.join` (https://docs.python.org/3/library/pathlib.html#operators). Vì vậy không mở thẳng kết quả nối với tên file từ client.",
        },
        {
          t: "**`resolve()` ra đường dẫn thật** — bỏ `..` và đi theo symlink: `/srv/up/../conf/app.toml` thành `/srv/conf/app.toml`.",
          why: "Kiểm chuỗi trước bước này thì `..` hay symlink vẫn lọt, vì chuỗi trông như nằm trong `base`. Ví dụ code của bài gọi `(base / name).resolve()` rồi mới kiểm (https://docs.python.org/3/library/pathlib.html).",
        },
        {
          t: "**Kiểm `is_relative_to(base)`** — đường dẫn thật phải còn nằm trong thư mục cho phép.",
          why: "`base` cũng được `resolve()` trước, để hai bên so cùng dạng. Ví dụ trong bài: `a.png` qua, `../conf/app.toml` và `/etc/passwd` bị chặn.",
        },
        {
          t: "**Ngoài base thì ném lỗi** — `safe_path` ném `ValueError`; trong base mới trả `Path` cho caller mở.",
          why: "`Path` không chặn race giữa lúc kiểm và lúc mở file: process khác vẫn có thể đổi file ở giữa hai bước. Bước kiểm này chỉ chặn tên file độc hại từ client.",
        },
      ],
    },
    {
      title: "Thao tác hay dùng với `Path`",
      table: {
        head: ["Việc", "Cách viết", "Lưu ý"],
        rows: [
          {
            cells: ["Nối đường dẫn", "`base / \"conf\" / \"app.toml\"`", "Đoạn tuyệt đối bỏ mọi đoạn đứng trước."],
            why: "Docs: nếu đối số của `/` là đường dẫn tuyệt đối thì đường dẫn trước bị bỏ, như `os.path.join` (https://docs.python.org/3/library/pathlib.html#operators). Ví dụ trong docs: `p / '/an_absolute_path'` cho ra `/an_absolute_path`; chạy thử trên Windows, `root / \"/etc/passwd\"` thành `C:/etc/passwd`. Vì vậy không nối thẳng tên file từ client.",
          },
          ["Tên và đuôi", "`p.name`, `p.stem`, `p.suffix`, `p.parent`", "Chỉ xử lý chuỗi, không đụng ổ đĩa."],
          {
            cells: ["Tạo thư mục", "`p.mkdir(parents=True, exist_ok=True)`", "Giống `mkdir -p`."],
            why: "`parents=True` tạo thư mục cha còn thiếu; `exist_ok=True` không ném `FileExistsError` khi thư mục đã có, trừ khi đường dẫn đó là file (https://docs.python.org/3/library/pathlib.html#pathlib.Path.mkdir).",
          },
          {
            cells: ["Xoá file", "`p.unlink(missing_ok=True)`", "Giống `rm -f`, có từ 3.8."],
            why: "Mặc định `missing_ok=False` nên file không tồn tại thì ném `FileNotFoundError` (https://docs.python.org/3/library/pathlib.html#pathlib.Path.unlink).",
          },
          {
            cells: ["Duyệt thư mục", "`glob(\"*.log\")`, `rglob(\"*.log\")`, `walk()`", "Thứ tự trả về không xác định."],
            why: "`rglob(p)` bằng `glob()` với mẫu `p` có thêm tiền tố hai dấu sao và gạch chéo; hai dấu sao khớp mọi số tầng thư mục, kể cả không tầng nào (https://docs.python.org/3/library/pathlib.html#pathlib.Path.glob). Docs nói kết quả không theo thứ tự, cần thì `sorted()`. `Path.walk()` có từ 3.12.",
          },
          {
            cells: ["Đổi tên đè đích", "`p.replace(target)`", "`rename` trên Windows lỗi nếu đích đã có."],
            why: "`rename` trên Unix đè file đích im lặng, trên Windows ném `FileExistsError`; `replace` luôn đè file hoặc thư mục rỗng ở đích (https://docs.python.org/3/library/pathlib.html#pathlib.Path.rename).",
          },
        ],
      },
    },
    {
      title: "shutil: copy, move, xoá cả cây",
      table: {
        head: ["Hàm", "Làm gì", "Lưu ý"],
        rows: [
          ["`copyfile(src, dst)`", "Chỉ copy nội dung.", "Không giữ permission hay thời gian sửa."],
          ["`copy(src, dst)`", "Nội dung và permission mode.", "Mất thời gian tạo, thời gian sửa."],
          {
            cells: ["`copy2(src, dst)`", "Như `copy`, cố giữ thêm metadata.", "Vẫn mất owner, group, ACL."],
            why: "Docs cảnh báo cả `copy` và `copy2` không copy được mọi metadata: trên POSIX mất owner, group, ACL; trên Windows mất owner, ACL, alternate data stream (https://docs.python.org/3/library/shutil.html).",
          },
          {
            cells: ["`copytree(src, dst)`", "Copy cả cây thư mục.", "Đích đã có thì cần `dirs_exist_ok=True`."],
            why: "Mặc định `dirs_exist_ok=False` nên đích tồn tại thì ném `FileExistsError`; bật lên thì file trùng tên ở đích bị ghi đè (https://docs.python.org/3/library/shutil.html#shutil.copytree). Tham số có từ 3.8.",
          },
          {
            cells: ["`move(src, dst)`", "Đổi tên nếu cùng filesystem.", "Khác filesystem thì copy rồi xoá nguồn."],
            why: "`move` ưu tiên `os.rename`; khi `os.rename` lỗi thì dùng `copy_function` (mặc định `copy2`) rồi xoá nguồn (https://docs.python.org/3/library/shutil.html#shutil.move). Suy luận: nhánh copy rồi xoá không nguyên tử, process khác có thể thấy file dở.",
          },
          {
            cells: ["`rmtree(path)`", "Xoá cả cây thư mục.", "Lỗi từng file xử lý qua `onexc`."],
            why: "`onexc` có từ 3.12 và thay `onerror` đã deprecated; docs có ví dụ bỏ cờ read-only trên Windows rồi thử xoá lại (https://docs.python.org/3/library/shutil.html#shutil.rmtree).",
          },
        ],
      },
    },
    {
      title: "Path, mode x, newline, rglob, chặn path traversal",
      code: {
        lang: "python",
        lines: [
          "import shutil, tempfile",
          "from pathlib import Path",
          "",
          ["with tempfile.TemporaryDirectory() as tmp:", "Thư mục tạm, tự xoá cả cây khi thoát `with`."],
          "    root = Path(tmp)",
          "    cfg = root / \"conf\" / \"app.toml\"",
          "    cfg.parent.mkdir(parents=True, exist_ok=True)",
          "    cfg.write_text(\"port = 8080\\n\", encoding=\"utf-8\")",
          ["    print(cfg.name, cfg.stem, cfg.suffix)", "→ `app.toml app .toml`."],
          ["    print((root / \"/etc/passwd\").as_posix())", "→ Windows `C:/etc/passwd`; Linux `/etc/passwd`: `root` bị bỏ."],
          "",
          "    try:",
          "        with open(cfg, \"x\", encoding=\"utf-8\") as f:",
          "            f.write(\"đè\")",
          "    except FileExistsError:",
          ["        print(\"x: file đã có, không ghi đè\")", "→ in dòng này; nội dung cũ còn nguyên."],
          "",
          "    raw = root / \"crlf.txt\"",
          "    raw.write_bytes(b\"a\\r\\nb\\r\\n\")",
          ["    print(repr(raw.read_text(encoding=\"utf-8\")))", "→ `'a\\nb\\n'`: mặc định đổi `\\r\\n` thành `\\n`."],
          "    with open(raw, encoding=\"utf-8\", newline=\"\") as f:",
          ["        print(repr(f.read()))", "→ `'a\\r\\nb\\r\\n'`: `newline=\"\"` giữ nguyên."],
          "",
          "    logs = root / \"logs\" / \"2026\"",
          "    logs.mkdir(parents=True)",
          "    for i in range(3):",
          "        (logs / f\"{i}.log\").write_text(\"x\\n\" * (i + 1), encoding=\"utf-8\")",
          ["    print(sorted(p.name for p in root.rglob(\"*.log\")))", "→ `['0.log', '1.log', '2.log']`."],
          "    with open(logs / \"2.log\", encoding=\"utf-8\") as f:",
          ["        print(sum(1 for _ in f))", "→ `3`: duyệt từng dòng, không nạp cả file."],
          "",
          "    base = (root / \"uploads\").resolve()",
          "    base.mkdir()",
          "    def safe_path(name: str) -> Path:",
          ["        p = (base / name).resolve()", "`resolve()` bỏ `..` và đi theo symlink."],
          "        if not p.is_relative_to(base):",
          "            raise ValueError(f\"ngoài thư mục: {name}\")",
          "        return p",
          ["    print(safe_path(\"a.png\").name)", "→ `a.png`."],
          "    for bad in [\"../conf/app.toml\", \"/etc/passwd\"]:",
          "        try:",
          "            safe_path(bad)",
          "        except ValueError as e:",
          ["            print(e)", "→ `ngoài thư mục: ../conf/app.toml`, rồi `/etc/passwd`."],
          "",
          "    shutil.copytree(root / \"logs\", root / \"backup\")",
          ["    print(len(list((root / \"backup\").rglob(\"*.log\"))))", "→ `3`."],
          "    shutil.rmtree(root / \"logs\")",
          ["    print((root / \"logs\").exists())", "→ `False`."],
        ],
      },
    },
  ],
  points: [
    {
      t: "**Luôn truyền `encoding=\"utf-8\"`** cho file text; encoding mặc định đổi theo máy trước 3.15.",
      why: "Không có UTF-8 Mode thì `open()` dùng `locale.getencoding()`; PEP 686 bật UTF-8 Mode mặc định từ 3.15 (https://docs.python.org/3/library/io.html#text-encoding). Xem str, bytes & Encoding Errors.",
    },
    {
      t: "**`newline`**: đọc mặc định đổi `\\r\\n` thành `\\n`, ghi đổi `\\n` thành `os.linesep`; file CSV mở với `newline=\"\"`.",
      why: "`newline=None` bật universal newlines khi đọc và dịch `\\n` sang `os.linesep` khi ghi (https://docs.python.org/3/library/functions.html#open). Module `csv` tự xử lý xuống dòng; thiếu `newline=\"\"` thì xuống dòng trong field có quote đọc sai, còn trên Windows ghi thừa `\\r` (https://docs.python.org/3/library/csv.html).",
    },
    {
      t: "**File lớn: duyệt `for line in f`**, không gọi `read()` hay `readlines()` nạp cả file vào RAM.",
      why: "Mọi file object hỗ trợ iterator protocol và trả từng dòng; docs nhắc không cần gọi `readlines()` để duyệt (https://docs.python.org/3/library/io.html#io.IOBase). File nhị phân không có dòng thì đọc từng khối `f.read(1 << 16)`.",
    },
    {
      t: "**Chặn path traversal**: `resolve()` đường dẫn cuối rồi kiểm `is_relative_to(base)`; không kiểm trên chuỗi chưa resolve.",
      why: "`is_relative_to` chỉ so chuỗi, không đọc filesystem và không xử lý `..` (https://docs.python.org/3/library/pathlib.html#pathlib.PurePath.is_relative_to). `resolve()` là phương thức duy nhất loại `..` và đi theo symlink (https://docs.python.org/3/library/pathlib.html#pathlib.Path.resolve). Xem Kiểm và phục vụ file không tin cậy.",
    },
    {
      t: "**Ghi đè file quan trọng**: ghi ra file tạm cùng thư mục rồi `os.replace`, không mở thẳng file đích ở mode `w`.",
      why: "Mode `w` xoá nội dung ngay khi mở, nên crash giữa chừng để lại file rỗng hoặc dở (https://docs.python.org/3/library/functions.html#open). Thứ tự flush, fsync và đổi tên: xem Buffer, Flush & fsync.",
    },
    {
      t: "**File tạm**: dùng `TemporaryDirectory`, `NamedTemporaryFile` hoặc `mkstemp`; không dùng `mktemp`.",
      why: "`mktemp` chỉ sinh tên, nên process khác có thể tạo file trùng tên trước bạn; deprecated từ 2.3 (https://docs.python.org/3/library/tempfile.html#tempfile.mktemp). `mkstemp` tạo file bằng `O_EXCL`, chỉ user tạo đọc ghi được, nhưng bạn phải tự đóng fd và xoá file.",
    },
  ],
  tips: [
    { t: "Hỏi \"lưu file theo tên client gửi thế nào?\": sinh tên mới phía server; buộc dùng tên client thì `resolve()` rồi kiểm `is_relative_to`.", why: "Nối thẳng tên client vào `Path` để lọt cả `../` lẫn đường dẫn tuyệt đối." },
  ],
  cards: [
    ["Mở `open(p, \"w\")` một file đã có thì nội dung cũ ra sao?", "Bị xoá ngay khi mở. Muốn không đè thì dùng mode `x`, nó ném `FileExistsError`."],
    ["`Path(\"/srv/uploads\") / \"/etc/passwd\"` cho kết quả gì?", "`/etc/passwd`: đoạn tuyệt đối bỏ mọi đoạn đứng trước, như `os.path.join`."],
    ["`shutil.copy` và `shutil.copy2` khác nhau thế nào?", "`copy2` cố giữ thêm metadata như thời gian sửa; cả hai vẫn mất owner và ACL."],
  ],
});
