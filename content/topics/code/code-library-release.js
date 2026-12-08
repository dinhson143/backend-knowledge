BK.topic({
  id: "code-library-release",
  track: "code",
  section: "code-collab",
  title: "Library Release & Deprecation",
  goal: "Phát hành thư viện nội bộ có changelog, cổng chặn breaking change và lộ trình deprecation",
  needs: ["code-commit-pr", "code-api-design-code"],
  tldr: {
    t: "Phát hành thư viện: **Release PR** gom commit thành version và changelog, CI so API với bản trước để chặn **breaking change**, API cũ qua **deprecation** ít nhất một bản MINOR trước khi xoá.",
    why: "SemVer FAQ: trước khi xoá một chức năng ở bản MAJOR, nên có ít nhất một bản MINOR chứa cảnh báo deprecation để người dùng chuyển dần (https://semver.org/). Nghĩa của MAJOR, MINOR, PATCH và diamond dependency: xem Shared Library hay Service riêng?. Cách giữ chữ ký hàm tương thích: xem Thiết kế API ở mức code.",
  },
  story: {
    problem: "Team nền đổi tên một tham số trong bản 2.3.1; năm service tự nâng bản patch và cùng vỡ build một sáng.",
    idea: "Commit quyết định số version, CI so API với tag trước, API cũ chỉ bị xoá sau một giai đoạn cảnh báo.",
    tradeoff: "Giữ API cũ song song và hỗ trợ nhiều bản MAJOR cùng lúc tốn công bảo trì.",
  },
  diagrams: [
    {
      src: "content/svg/code-library-release-pipeline.svg",
      caption: "Năm bước từ commit tới registry (commit khai loại, CI so API, Release PR, merge gắn tag, job publish) và lộ trình deprecation send_mail từ bản MINOR 2.4.0 tới bản MAJOR 3.0.0.",
      source: "https://github.com/googleapis/release-please",
    },
  ],
  sections: [
    {
      title: "Một bản phát hành đi qua pipeline",
      intro: "Năm bước từ commit tới package trên registry; mỗi bước dùng kết quả của bước trước.",
      flow: true,
      points: [
        {
          t: "**Commit khai loại thay đổi** — `fix:`, `feat:`, hoặc thêm `!` khi phá tương thích.",
          why: "Release Please đọc Conventional Commits: `fix` thành PATCH, `feat` thành MINOR, có `!` như `feat!:` hay `refactor!:` thành MAJOR (https://github.com/googleapis/release-please). Cách viết commit: xem Commit & mô tả PR.",
        },
        {
          t: "**CI so API với tag trước** — có thay đổi phá tương thích thì PR đỏ.",
          why: "`griffe check mypackage` so code hiện tại với tag mới nhất, bắt tham số bị xoá, đổi default, thành bắt buộc, và object bị xoá. Chưa bắt đổi kiểu trả về (https://mkdocstrings.github.io/griffe/guide/users/checking/). Công cụ không đọc commit; cho qua khi commit có `!` và đang nhắm bản MAJOR là luật đội tự đặt (suy luận).",
        },
        {
          t: "**Release PR tự cập nhật** — mỗi lần merge vào main, bot sửa số version và changelog trong một PR mở sẵn.",
          why: "Release Please không phát hành ở mỗi lần merge mà giữ một Release PR luôn mới; người phát hành chọn lúc merge PR đó (https://github.com/googleapis/release-please).",
        },
        {
          t: "**Merge Release PR** — bot gắn tag version và tạo GitHub Release từ tag đó.",
          why: "Khi merge, Release Please cập nhật CHANGELOG.md và file version theo ngôn ngữ (ví dụ `package.json`), gắn tag rồi tạo release (https://github.com/googleapis/release-please).",
        },
        {
          t: "**Job publish đẩy lên registry** — chạy khi có tag mới, là bước riêng.",
          why: "Release Please không publish lên package manager (https://github.com/googleapis/release-please). Job publish nên xin credential ngắn hạn thay cho token lưu sẵn; xem CI/CD an toàn (DevSecOps).",
        },
      ],
    },
    {
      title: "Bản dùng thử trước MAJOR",
      points: [
        {
          t: "**Pre-release** như `2.0.0-rc.1` cho bên dùng thử bản MAJOR trước khi chốt, và đứng trước `2.0.0` khi so version.",
          why: "SemVer: pre-release là phần sau dấu gạch, thứ tự ví dụ `1.0.0-alpha < 1.0.0-alpha.1 < 1.0.0-beta < 1.0.0-rc.1 < 1.0.0` (https://semver.org/). Lệnh `go` mặc định chọn bản chính thức, nên phải ghi rõ bản pre-release mới lấy được (https://go.dev/doc/modules/release-workflow).",
        },
      ],
    },
    {
      title: "Changelog theo Keep a Changelog",
      intro: "Changelog viết cho người dùng thư viện, bản mới nhất ở trên, mỗi bản chia theo loại thay đổi.",
      table: {
        head: ["Mục", "Ghi gì"],
        rows: [
          ["`Added`, `Changed`, `Fixed`", "Tính năng mới, hành vi đổi, lỗi đã sửa."],
          { cells: ["`Deprecated`", "API sắp bị xoá, kèm API thay thế và bản dự kiến xoá."], why: "Mục này báo trước cho người dùng; tới bản xoá thật thì ghi vào `Removed` (https://keepachangelog.com/en/1.1.0/)." },
          ["`Removed`", "API đã xoá trong bản này, thường là bản MAJOR."],
          ["`Security`", "Lỗ hổng đã vá, để người dùng biết phải nâng gấp."],
          { cells: ["`Unreleased`", "Thay đổi đã merge, chưa phát hành."], why: "Người dùng thấy trước thay đổi sắp tới; lúc phát hành chỉ cần chuyển các dòng này sang mục version mới (https://keepachangelog.com/en/1.1.0/)." },
          { cells: ["`[YANKED]` ở tiêu đề bản", "Bản đã rút vì lỗi nghiêm trọng hoặc lỗ hổng."], why: "Ví dụ `## [0.0.5] - 2014-12-13 [YANKED]`. Keep a Changelog cũng khuyên không dán thẳng git log: commit ghi thay đổi code, changelog ghi khác biệt người dùng cần biết (https://keepachangelog.com/en/1.1.0/)." },
        ],
      },
    },
    {
      title: "Lộ trình deprecation",
      intro: "Bốn bước theo thứ tự; bỏ bước đo người gọi thì người dùng chỉ biết khi build đỏ.",
      flow: true,
      points: [
        {
          t: "**Đánh dấu và phát bản MINOR** — ghi API thay thế trong doc và changelog.",
          why: "SemVer bắt buộc tăng MINOR khi đánh dấu deprecated một phần API công khai (https://semver.org/).",
        },
        {
          t: "**Cảnh báo cả hai phía** — lúc chạy và lúc type check; Python 3.13 có `@warnings.deprecated`.",
          why: "Decorator phát `DeprecationWarning` khi gọi hàm hoặc tạo instance, lưu message ở `__deprecated__`, và type checker báo ở mọi chỗ dùng (https://docs.python.org/3/library/warnings.html). `DeprecationWarning` bị ẩn mặc định trừ trong `__main__`, nên test runner được khuyên bật lại (https://peps.python.org/pep-0565/).",
        },
        {
          t: "**Đo ai còn gọi** — tìm repo và service còn dùng API cũ, nhắc từng owner.",
          why: "Với thư viện nội bộ, người phát hành tìm được bên dùng bằng code search hoặc metric gắn trong hàm cũ; đây là lợi thế so với thư viện công khai (suy luận). Gán owner cho từng repo: xem Code ownership & CODEOWNERS.",
        },
        {
          t: "**Xoá ở bản MAJOR** — ghi vào `Removed` của changelog.",
          why: "Bản MAJOR mới cùng tồn tại với bản cũ trên registry, nên service chưa sẵn sàng vẫn ở lại MAJOR cũ và nâng dần. Go đi xa hơn: từ v2 phải đổi module path thành `.../v2`, nên không ai nâng nhầm (https://go.dev/doc/modules/release-workflow).",
        },
      ],
      code: {
        lang: "python",
        lines: [
          "import warnings",
          ["from warnings import deprecated", "Có từ Python 3.13."],
          "",
          "def send_email(to, subject, *, body=\"\"):",
          "    return f\"{to}|{subject}|{body}\"",
          "",
          ["@deprecated(\"send_mail is deprecated; use send_email\")", "Type checker báo mọi chỗ gọi `send_mail`."],
          ["def send_mail(to, subject):", "Giữ hàm cũ, chuyển tiếp sang hàm mới."],
          "    return send_email(to, subject)",
          "",
          "with warnings.catch_warnings(record=True) as w:",
          ["    warnings.simplefilter(\"always\")", "Hiện mọi warning, kể cả loại bị ẩn mặc định."],
          ["    print(send_mail(\"a@x.io\", \"hi\"))", "In `a@x.io|hi|`."],
          ["print(w[0].category.__name__, w[0].message)", "In `DeprecationWarning send_mail is deprecated; use send_email`."],
          ["print(send_mail.__deprecated__)", "In lại message đã truyền cho decorator."],
        ],
      },
    },
    {
      title: "Rút một bản đã phát hành lỗi",
      table: {
        head: ["Cách", "Tác dụng", "Bản cũ còn tải được?"],
        rows: [
          {
            cells: ["Phát bản mới sửa lỗi", "Luôn làm: bản sửa thay bản lỗi trong range của người dùng.", "Có, không sửa nội dung bản đã phát hành."],
            why: "SemVer: lỡ phá tương thích trong bản MINOR thì sửa và phát bản MINOR mới; sửa lại bản đã phát hành là không chấp nhận được (https://semver.org/).",
          },
          {
            cells: ["`npm deprecate`", "Ai cài bản trong range sẽ thấy cảnh báo.", "Có; truyền message rỗng `\"\"` để bỏ cảnh báo."],
            why: "Ví dụ `npm deprecate my-thing@\"< 0.2.3\" \"critical bug fixed in v0.2.3\"`. Range tính cả bản pre-release, và chỉ owner của package chạy được (https://docs.npmjs.com/cli/v11/commands/npm-deprecate).",
          },
          {
            cells: ["Yank trên PyPI", "Installer bỏ qua bản bị yank khi có bản khác thoả yêu cầu.", "Có, khi pin đúng bản đó; yank gỡ lại được."],
            why: "PEP 592 gợi ý hai cách: chỉ dùng file bị yank khi nó là file duy nhất khớp pin `==` hoặc `===`, hoặc khớp đúng lockfile chỉ định. Installer nên cảnh báo khi cài file bị yank (https://peps.python.org/pep-0592/).",
          },
        ],
      },
    },
  ],
  tips: [
    "Hỏi đổi breaking thư viện nội bộ: deprecate ở MINOR, đo người gọi, xoá ở MAJOR, giữ MAJOR cũ cho service nâng dần.",
  ],
  cards: [
    ["Đánh dấu một hàm là deprecated thì tăng phần nào của version?", "Tăng MINOR; chỉ khi xoá hẳn hàm đó mới tăng MAJOR."],
    ["Vì sao không sửa lại bản đã phát hành có lỗi?", "Người đã cài bản đó sẽ có nội dung khác nhau cho cùng một version; phải phát bản mới và rút bản lỗi."],
    ["Release Please làm gì khi Release PR được merge?", "Cập nhật changelog và file version, gắn tag, tạo GitHub Release; publish lên registry là job riêng."],
  ],
});
