// Khối code (D13) đã chạy bằng `python -I -X utf8` trên CPython 3.14.6 (Windows, pyexpat expat_2.8.1); khối XML chạy trong venv
// có defusedxml 0.7.1. Output in ra lấy từ lần chạy đó.
// Ranh giới: XXE, SSTI, injection nói chung ở sec-injection; shell=True, random/secrets ở code-secure-coding; pickle chi tiết ở
// py-serialization; literal_eval và AST ở pl-parsing-ast; mktemp ở py-files-pathlib; assert với -O ở code-error-handling.
BK.topic({
  id: "py-security-pitfalls",
  track: "py",
  section: "py-backend",
  title: "Bẫy bảo mật riêng của Python",
  goal: "Nhận ra API stdlib chạy code hoặc ghi file theo input và thay bằng cách an toàn",
  needs: ["py-serialization", "sec-injection"],
  tldr: {
    t: "**`eval`/`exec`** chạy code, `pickle` dựng object tuỳ ý, **`tarfile`** ghi được ra ngoài thư mục đích. Với input không tin cậy: dùng `json`, giải nén với **`filter=\"data\"`**, parse XML bằng `defusedxml`.",
    why: "Docs `eval` và `exec` cảnh báo hai hàm này chạy code tuỳ ý (https://docs.python.org/3/library/functions.html). `pickle` không an toàn với dữ liệu ngoài (https://docs.python.org/3/library/pickle.html). Trước 3.14, `tarfile` mặc định tin mọi metadata của archive (https://docs.python.org/3/library/tarfile.html).",
  },
  story: {
    problem: "Service nhận file `.tar` từ user và gọi `extractall()`; một member tên `../../app/config.py` ghi đè code.",
    idea: "Coi archive, XML và chuỗi biểu thức là dữ liệu không tin cậy, chỉ mở bằng API có kiểm soát.",
    tradeoff: "Filter chặt hơn có thể từ chối archive hợp lệ dùng symlink hoặc quyền đặc biệt.",
  },
  diagrams: [
    {
      src: "content/svg/py-security-pitfalls-tar-filter.svg",
      caption: "filter=\"data\" làm sạch tên, từ chối đường dẫn ra ngoài đích, link tuyệt đối và device file, bỏ uid, gid trước khi ghi.",
      source: "https://docs.python.org/3/library/tarfile.html#extraction-filters",
    },
  ],
  table: {
    head: ["API", "Rủi ro với input ngoài", "Dùng thay"],
    rows: [
      {
        cells: ["`eval()`, `exec()`", "Chạy code tuỳ ý của người gửi.", "`json.loads` hoặc parser riêng cho cú pháp nhỏ."],
        why: "Docs ghi gọi hai hàm này với input không tin cậy sẽ gây lỗ hổng bảo mật (https://docs.python.org/3/library/functions.html). Cần tính biểu thức số học thì viết parser riêng thay vì lọc chuỗi rồi `eval`.",
      },
      {
        cells: ["`eval(s, {\"__builtins__\": {}})`", "Vẫn chạy code: không phải cơ chế bảo mật.", "Không có bản `eval` an toàn; bỏ `eval`."],
        why: "Docs nói ghi đè `__builtins__` không phải cơ chế bảo mật, code vẫn truy cập được mọi builtin (https://docs.python.org/3/library/functions.html). Ví dụ bên dưới đi từ `()` qua `__subclasses__()` tới `BuiltinImporter`.",
      },
      {
        cells: ["`ast.literal_eval()`", "Không chạy code nhưng input nhỏ vẫn làm cạn bộ nhớ.", "`json.loads` có giới hạn cỡ request."],
        why: "Docs: input tương đối nhỏ có thể làm cạn bộ nhớ hoặc C stack và làm sập process, nên không khuyên dùng với dữ liệu không tin cậy (https://docs.python.org/3/library/ast.html). Xem Lexer, Parser & AST.",
      },
      {
        cells: ["`pickle`, `shelve`", "Unpickle gọi callable do payload chọn.", "JSON có schema; cần pickle thì ký HMAC."],
        why: "`shelve` lưu bằng pickle nên mang cùng rủi ro (https://docs.python.org/3/library/shelve.html). Cơ chế `__reduce__` và cách ký: xem Serialization: json, orjson & pickle.",
      },
      {
        cells: ["`tarfile.extractall()`", "Ghi file ra ngoài thư mục đích, tạo symlink, device file.", "`extractall(path, filter=\"data\")`."],
        why: "Python 3.12 thêm extraction filter; 3.12 và 3.13 không truyền filter thì cảnh báo `DeprecationWarning` rồi dùng `fully_trusted` (https://peps.python.org/pep-0706/). Từ 3.14 mặc định là `data` (https://docs.python.org/3/library/tarfile.html).",
      },
      {
        cells: ["`zipfile.extractall()`", "Zip bomb làm đầy disk; ghi đè file trùng tên.", "Tự giới hạn số member và tổng cỡ trước khi giải nén."],
        why: "`extract` bỏ `/` đầu, ổ đĩa và mọi thành phần `..` trong tên member, nhưng docs chỉ nói module cố ngăn ghi ra ngoài (https://docs.python.org/3/library/zipfile.html). Docs nêu zip bomb làm cạn disk mà không đưa giới hạn sẵn. Suy luận: cộng `ZipInfo.file_size` của mọi member là cách kiểm rẻ, nhưng trường này do archive khai nên vẫn cần giới hạn lúc ghi.",
      },
      {
        cells: ["`xml.etree`, `xml.sax`, `minidom`", "Entity expansion tốn RAM và CPU khi Expat cũ.", "`defusedxml.ElementTree.fromstring`."],
        why: "Docs Python nói billion laughs và quadratic blowup ảnh hưởng parser dùng Expat dưới 2.7.2 (https://docs.python.org/3/library/xml.html). Từ 3.7.1, SAX không xử lý external general entity trừ khi bật `feature_external_ges` (https://docs.python.org/3/library/xml.sax.html). Chạy thử trên 3.14: `sax` và `pulldom` bỏ qua entity trỏ tới file local, `etree` ném `ParseError`.",
      },
    ],
  },
  sections: [
    {
      title: "Một archive đi qua filter data",
      intro: "Năm bước theo các số trên sơ đồ, với `extractall(\"/srv/uploads/42\", filter=\"data\")`.",
      flow: true,
      points: [
        {
          t: "**Filter xét từng member** — filter nhận `TarInfo` và thư mục đích, trả member đã sửa hoặc ném lỗi.",
          why: "Từ 3.14 `data` là mặc định; 3.12 và 3.13 không truyền filter thì cảnh báo `DeprecationWarning` rồi dùng `fully_trusted` (https://peps.python.org/pep-0706/, https://docs.python.org/3/library/tarfile.html).",
        },
        {
          t: "**Làm sạch tên** — bỏ `/` đầu nên `/etc/cron.d/job` nằm trong đích; file thường được ghi, bỏ uid, gid.",
          why: "Filter `tar` bỏ dấu `/` đầu, chuẩn hoá `..` và xoá bit setuid, setgid; `data` làm thêm việc bỏ uid, gid (https://docs.python.org/3/library/tarfile.html#extraction-filters).",
        },
        {
          t: "**Ra ngoài đích bị từ chối** — `../../app/config.py` ném `OutsideDestinationError`.",
          why: "Filter tính đường dẫn tuyệt đối sau khi theo symlink; nằm ngoài thư mục đích là từ chối (https://docs.python.org/3/library/tarfile.html#extraction-filters).",
        },
        {
          t: "**Link nguy hiểm bị từ chối** — symlink tới `/etc/passwd` ném `AbsoluteLinkError`; link ra ngoài đích ném `LinkOutsideDestinationError`.",
          why: "Không chặn thì file ghi sau qua link đó sẽ rơi ra ngoài thư mục đích (https://docs.python.org/3/library/tarfile.html#extraction-filters).",
        },
        {
          t: "**Device file, pipe bị từ chối** — ném `SpecialFileError`; mọi lỗi trên là lớp con của `FilterError`.",
          why: "Mặc định lỗi dừng cả lần giải nén; `errorlevel=0` thì chỉ bỏ member đó (https://docs.python.org/3/library/tarfile.html). Filter không chống DoS, nên vẫn tự giới hạn số member và tổng cỡ.",
        },
      ],
    },
    {
      title: "Giải nén archive không tin cậy",
      points: [
        {
          t: "**Filter `data` cho tar** chặn đường dẫn tuyệt đối, `..` thoát ra ngoài, link trỏ ra ngoài và device file.",
          why: "`data` gồm mọi thứ của `tar` cộng chặn link tuyệt đối hoặc trỏ ra ngoài đích, chặn device và pipe, bỏ uid, gid (https://docs.python.org/3/library/tarfile.html). Bị chặn thì ném lớp con của `FilterError`; `errorlevel=0` chỉ ghi log rồi bỏ qua member.",
        },
        {
          t: "**Kiểm tính năng có filter** bằng `hasattr(tarfile, \"data_filter\")` thay vì so phiên bản Python.",
          why: "Docs ghi filter có thể được backport về bản cũ dưới dạng bản vá bảo mật, nên kiểm thuộc tính đáng tin hơn so số phiên bản (https://docs.python.org/3/library/tarfile.html).",
        },
        {
          t: "**Filter không chống DoS**: tự giới hạn số member và tổng cỡ sau giải nén.",
          why: "Docs tarfile nói filter có sẵn không chặn denial-of-service và không chặn mọi tính năng nguy hiểm (https://docs.python.org/3/library/tarfile.html). Kiểm cỡ cả trước và sau giải nén: xem Kiểm và phục vụ file không tin cậy.",
        },
        {
          t: "**`zipfile.Path` không làm sạch tên** như `extract()`; tự kiểm đường dẫn khi dùng nó.",
          why: "Docs khuyên resolve bằng `os.path.abspath()` rồi so với thư mục đích bằng `os.path.commonpath()` (https://docs.python.org/3/library/zipfile.html). Chặn path traversal bằng pathlib: xem pathlib, File I/O & shutil.",
        },
      ],
    },
    {
      title: "XML không tin cậy",
      points: [
        {
          t: "**Kiểm `pyexpat.EXPAT_VERSION`**: bản Expat quyết định parser stdlib có chống entity expansion không.",
          why: "Python dùng Expat đóng gói sẵn hoặc của hệ thống tuỳ cách build (https://docs.python.org/3/library/xml.html). Expat dưới 2.7.2 có thể bị billion laughs, quadratic blowup; dưới 2.6.0 bị large token với thời gian chạy bậc hai.",
        },
        {
          t: "**`defusedxml` từ chối mọi khai báo `<!ENTITY>`** theo mặc định, ném `EntitiesForbidden`.",
          why: "Mặc định `forbid_entities=True`, `forbid_external=True`, `forbid_dtd=False` (https://pypi.org/project/defusedxml/). `defusedxml.cElementTree` và `defusedxml.lxml` đã deprecated; dùng `defusedxml.ElementTree`.",
        },
        {
          t: "**Không tự bật entity ngoài** cho parser stdlib; mặc định Expat không đọc file local hay gọi mạng.",
          why: "Docs Python ghi Expat mặc định không truy cập file local và không mở kết nối mạng (https://docs.python.org/3/library/xml.html). XXE nói chung và cách OWASP khuyên tắt DTD: xem Injection ngoài SQL: XXE, SSTI, NoSQL.",
        },
      ],
    },
    {
      title: "Bẫy khác trong Security Considerations",
      intro: "Docs Python gom các module có cảnh báo bảo mật vào một trang; các mục dưới chưa có ở topic khác.",
      points: [
        {
          t: "**Chạy script bằng `python -I` hoặc `-P`** để thư mục hiện tại không vào đầu `sys.path`.",
          why: "Không có cờ này, thư mục của script hoặc thư mục hiện tại đứng đầu `sys.path`, nên file `json.py` cài sẵn ở đó được import thay module chuẩn. Không dùng được `-I` thì dùng `-P` hoặc biến `PYTHONSAFEPATH` (https://docs.python.org/3/library/security_warnings.html).",
        },
        {
          t: "**Config logging là code**: `fileConfig()` gọi `eval`, `dictConfig()` import callable có tên trong config.",
          why: "Docs dặn coi file config từ nguồn không tin cậy với \"extreme caution\". `logging.config.listen()` nhận config qua socket localhost; luôn truyền `verify` để bỏ config không nhận ra (https://docs.python.org/3/library/logging.config.html).",
        },
        {
          t: "**`multiprocessing` `Connection.recv()` unpickle dữ liệu nhận được**, nên chỉ nối với process tin cậy.",
          why: "Docs liệt kê `Connection.recv()` dùng pickle trong danh sách cảnh báo (https://docs.python.org/3/library/security_warnings.html). Listener mở ra mạng mà không xác thực là chạy được code từ xa.",
        },
        {
          t: "**`http.server` không dành cho production**, chỉ có kiểm tra bảo mật cơ bản.",
          why: "Docs ghi rõ module này chỉ hiện thực các kiểm tra bảo mật cơ bản (https://docs.python.org/3/library/security_warnings.html). Chỉ dùng để chia sẻ file nhanh trên máy dev.",
        },
      ],
    },
    {
      title: "Ví dụ: tarfile chặn ../, zipfile làm sạch tên, eval vượt __builtins__",
      code: {
        lang: "python",
        lines: [
          "import ast, io, pathlib, tarfile, tempfile, zipfile",
          "",
          "def tar_with(name: str) -> io.BytesIO:",
          "    buf = io.BytesIO()",
          "    with tarfile.open(fileobj=buf, mode=\"w\") as tf:",
          "        info = tarfile.TarInfo(name)",
          "        info.size = 2",
          "        tf.addfile(info, io.BytesIO(b\"x\\n\"))",
          "    buf.seek(0)",
          "    return buf",
          "",
          "with tempfile.TemporaryDirectory() as d:",
          "    with tarfile.open(fileobj=tar_with(\"../evil.txt\")) as tf:",
          "        try:",
          ["            tf.extractall(d, filter=\"data\")", "Ghi rõ filter để chạy giống nhau trên 3.12 và 3.14."],
          "        except tarfile.FilterError as exc:",
          ["            print(type(exc).__name__)", "→ `OutsideDestinationError`."],
          "",
          "    zbuf = io.BytesIO()",
          "    with zipfile.ZipFile(zbuf, \"w\") as zf:",
          "        zf.writestr(\"../evil.txt\", \"x\")",
          "    with zipfile.ZipFile(zbuf) as zf:",
          "        zf.extractall(d)",
          ["    print(sorted(p.name for p in pathlib.Path(d).iterdir()))", "→ `['evil.txt']`: `..` bị bỏ, file nằm trong `d`."],
          "",
          ["print(ast.literal_eval(\"{'a': [1, 2]}\"))", "→ `{'a': [1, 2]}`."],
          "try:",
          "    ast.literal_eval(\"__import__('os').getcwd()\")",
          "except ValueError:",
          ["    print(\"literal_eval từ chối lời gọi hàm\")", "Chỉ nhận literal, không nhận lời gọi hay toán tử."],
          "",
          "escape = \"[c for c in ().__class__.__base__.__subclasses__() if c.__name__ == 'BuiltinImporter']\"",
          ["print(eval(escape, {\"__builtins__\": {}}))", "→ `[<class '_frozen_importlib.BuiltinImporter'>]`: xoá builtins không chặn được."],
        ],
      },
    },
    {
      title: "Ví dụ: etree mở entity, defusedxml từ chối",
      code: {
        lang: "python",
        lines: [
          "import xml.etree.ElementTree as ET",
          "import defusedxml.ElementTree as DET",
          "from defusedxml import EntitiesForbidden",
          "",
          "doc = '<!DOCTYPE r [<!ENTITY a \"aaaa\"><!ENTITY b \"&a;&a;&a;\">]><r>&b;</r>'",
          ["print(ET.fromstring(doc).text)", "→ `aaaaaaaaaaaa`: entity lồng nhau được mở ra."],
          "try:",
          "    DET.fromstring(doc)",
          "except EntitiesForbidden as exc:",
          ["    print(type(exc).__name__)", "→ `EntitiesForbidden`."],
          "",
          "ext = '<!DOCTYPE r [<!ENTITY x SYSTEM \"file:///etc/passwd\">]><r>&x;</r>'",
          "try:",
          "    ET.fromstring(ext)",
          "except ET.ParseError as exc:",
          ["    print(\"ParseError:\", exc)", "→ `undefined entity &x;`: etree không đọc entity ngoài."],
        ],
      },
    },
  ],
  tips: [
    "Bị hỏi \"có cách nào `eval` an toàn không\": trả lời không; xoá `__builtins__` vẫn bị vượt, nên đổi sang `json` hoặc parser riêng.",
  ],
  cards: [
    ["Vì sao `eval(s, {\"__builtins__\": {}})` vẫn nguy hiểm?", "Code đi từ object có sẵn như `()` qua `__subclasses__()` tới class nhập module; docs nói đây không phải cơ chế bảo mật."],
    ["`tarfile.extractall()` không có filter làm gì trên 3.13 và 3.14?", "3.13 cảnh báo `DeprecationWarning` rồi tin mọi metadata (`fully_trusted`); 3.14 mặc định dùng filter `data`."],
    ["`zipfile.extractall()` đã chặn `..`, còn rủi ro gì?", "Zip bomb làm đầy disk và ghi đè file trùng tên; phải tự giới hạn số member và tổng cỡ giải nén."],
  ],
});
