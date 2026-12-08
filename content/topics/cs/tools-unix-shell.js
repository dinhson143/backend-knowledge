BK.topic({
  id: "tools-unix-shell",
  track: "cs",
  section: "cs-os",
  title: "Unix Shell & Text Tools",
  goal: "Xử lý log trên server bằng pipe, grep, sed, awk, xargs và ssh",
  needs: ["os-process-lifecycle"],
  tldr: {
    t: "Shell nối tool nhỏ bằng **pipe** (`|`): stdout lệnh này thành stdin lệnh kia. **Redirect** (`>`, `<`) đổi nơi đọc ghi. `grep`, `sed`, `awk`, `sort`, `uniq` đủ đếm, lọc log.",
    why: "Shell lo việc nối, mỗi tool chỉ làm một việc; redirect do shell xử lý chứ không phải chương trình (https://missing.csail.mit.edu/2020/course-shell/).",
  },
  story: {
    problem: "Server lỗi lúc nửa đêm, log vài GB, không có dashboard để hỏi IP nào gọi nhiều nhất.",
    idea: "Ghép lệnh có sẵn: cắt cột, sort, đếm trùng, sort lại, lấy đầu danh sách.",
    tradeoff: "Một dòng lệnh dài nhanh để viết nhưng khó đọc; việc lặp lại nên thành script có test.",
  },
  diagrams: [
    {
      src: "content/svg/tools-unix-shell-pipeline.svg",
      caption: "Năm process nối nhau bằng pipe chạy cùng lúc, mỗi bước biến đổi luồng dòng, và `head` thoát sớm làm bên ghi nhận `SIGPIPE`.",
      source: "https://man7.org/linux/man-pages/man7/pipe.7.html",
    },
  ],
  table: {
    head: ["Tool", "Làm gì", "Ví dụ"],
    rows: [
      { cells: ["`grep`", "Lọc dòng khớp pattern", "`grep -c ' 500$' access.log`"], why: "MIT mô tả grep là tool tìm pattern chung, có cờ `-v` đảo kết quả và `-C` in dòng xung quanh (https://missing.csail.mit.edu/2020/shell-tools/)." },
      { cells: ["`sed`", "Sửa dòng bằng `s/REGEX/THAY/`", "`sed 's/.*Disconnected from //'`"], why: "`sed` là stream editor; regex của nó hơi khác thường và không có non-greedy (https://missing.csail.mit.edu/2020/data-wrangling/)." },
      { cells: ["`awk`", "Xử lý cột và điều kiện", "`awk '{print $2}'`"], why: "`awk` là ngôn ngữ lập trình rất hợp xử lý luồng văn bản (https://missing.csail.mit.edu/2020/data-wrangling/)." },
      ["`sort`, `uniq -c`", "Sắp xếp, đếm dòng trùng liền nhau", "`sort | uniq -c`"],
      ["`xargs`", "Biến stdin thành đối số", "`find . -name '*.tmp' -print0 | xargs -0 rm`"],
    ],
  },
  points: [
    {
      t: "**Pipe** là kênh một chiều giữa hai process: một đầu ghi, một đầu đọc, và là luồng byte không có ranh giới message (https://man7.org/linux/man-pages/man7/pipe.7.html).",
      why: "Đọc pipe rỗng thì chờ, ghi pipe đầy thì chờ. Nhờ đó lệnh sau chạy song song với lệnh trước và không cần file trung gian.",
    },
    {
      t: "**EOF và SIGPIPE**: mọi đầu ghi đóng thì `read` trả 0; mọi đầu đọc đóng thì `write` nhận `SIGPIPE`. Vì vậy `... | head -n 1` dừng lệnh trước (https://man7.org/linux/man-pages/man7/pipe.7.html).",
      why: "Không có tín hiệu này thì lệnh ghi cứ chờ mãi một pipe không còn ai đọc.",
    },
    {
      t: "**Redirect**: `> file` ghi, `>> file` ghi thêm, `< file` đọc, `2>` chuyển stderr.",
      why: "Shell mở file trước khi chạy lệnh, bằng quyền của người dùng, nên `sudo echo 3 > f` vẫn lỗi quyền; dùng `echo 3 | sudo tee f` (https://missing.csail.mit.edu/2020/course-shell/).",
    },
    "**xargs** chạy lệnh với stdin làm đối số. Tên file có khoảng trắng cần `find -print0 | xargs -0` hoặc `xargs -d '\\n'` (https://missing.csail.mit.edu/2020/shell-tools/).",
    "**ssh**: `ssh user@host lệnh` chạy lệnh từ xa và pipe hoạt động cả hai chiều. Đăng nhập bằng cặp khoá (`ssh-keygen -t ed25519`), server kiểm `.ssh/authorized_keys` (https://missing.csail.mit.edu/2020/command-line/).",
    {
      t: "**Exit status của pipeline** là của lệnh cuối; `set -o pipefail` làm pipeline báo lỗi khi bất kỳ lệnh nào lỗi.",
      why: "Không có `pipefail` thì `curl ... | grep x` trả 0 dù `curl` lỗi, và `set -e` không dừng script (https://www.gnu.org/software/bash/manual/html_node/Pipelines.html). Script vận hành nên mở đầu bằng `set -euo pipefail`.",
    },
    {
      t: "**Job control**: `Ctrl-C` gửi `SIGINT`, `Ctrl-Z` tạm dừng, `bg`/`fg` đưa job xuống nền hoặc lên trước.",
      why: "Job nền nhận `SIGHUP` khi terminal đóng; `nohup` hoặc `disown` chặn việc đó nên job sống tiếp (https://missing.csail.mit.edu/2020/command-line/).",
    },
  ],
  sections: [
    {
      title: "Một pipeline chạy thế nào",
      flow: true,
      points: [
        {
          t: "**Shell tạo pipe** và fork mỗi lệnh thành một process, nối stdout lệnh trước vào stdin lệnh sau.",
          why: "Mỗi lệnh trong pipeline nhiều lệnh chạy trong subshell riêng (https://www.gnu.org/software/bash/manual/html_node/Pipelines.html). Các process chạy cùng lúc, nên dữ liệu chảy qua mà không cần file trung gian.",
        },
        {
          t: "**Kernel đệm giữa hai lệnh**: pipe đầy thì bên ghi chờ, rỗng thì bên đọc chờ.",
          why: "Từ Linux 2.6.11 pipe chứa 65.536 byte trên máy trang 4 KB (https://man7.org/linux/man-pages/man7/pipe.7.html). Nhờ chặn khi đầy, lệnh nhanh không làm tràn RAM khi lệnh sau chậm.",
        },
        {
          t: "**`sort` đưa dòng trùng lại cạnh nhau**, rồi `uniq -c` mới đếm đúng.",
          why: "`uniq -c` chỉ gộp dòng trùng liền nhau, nên bỏ `sort` thì cùng một IP bị đếm thành nhiều dòng. `sort` phải đọc hết input mới in được dòng đầu.",
        },
        {
          t: "**`head -n 2` thoát sớm**; lệnh trước ghi tiếp thì nhận `SIGPIPE` và dừng.",
          why: "Mọi đầu đọc đã đóng thì `write` nhận `SIGPIPE` (https://man7.org/linux/man-pages/man7/pipe.7.html). Vì vậy `... | head` trên file vài GB dừng ngay khi đủ dòng, không đọc hết file.",
        },
      ],
    },
    {
      title: "Ví dụ: top IP trong access log (bash, GNU coreutils)",
      code: {
        lang: "bash",
        lines: [
            "cat > access.log <<'EOF'",
            "10.0.0.7 - GET /a 200",
            "10.0.0.9 - GET /b 500",
            "10.0.0.7 - GET /c 200",
            "10.0.0.7 - POST /a 500",
            "10.0.0.9 - GET /a 200",
            "10.0.0.3 - GET /b 200",
            "EOF",
            "",
            ["awk '{print $1}' access.log | sort | uniq -c | sort -nr | head -n 2", "Top IP: \"3 10.0.0.7\" rồi \"2 10.0.0.9\". Cắt cột 1, sort, đếm trùng, sort giảm dần, lấy 2 dòng đầu."],
            ["awk '$5 == 500' access.log | wc -l", "2: awk lọc dòng có cột 5 bằng 500, wc đếm dòng."],
            ["grep -c ' 500$' access.log", "2: cùng kết quả bằng grep."],
            ["sed 's/^10\\.0\\.0\\./host-/' access.log | head -n 1", "host-7 - GET /a 200: sed thay phần đầu dòng."],
            ["printf 'a.txt\\nb c.txt\\n' | xargs -d '\\n' -n 1 echo file:", "Mỗi dòng thành một đối số, tên có khoảng trắng vẫn nguyên (xargs -d của GNU)."],
            ["echo hello > out.txt && cat < out.txt | tr a-z A-Z", "HELLO: > ghi file, < đọc file, | nối stdout sang stdin."],
        ],
      },
    },
  ],
  tips: [
    "Thử từng khúc pipe một trước khi nối; thêm `| head` khi khám file lớn để khỏi đọc hết.",
  ],
  cards: [
    ["Pipe nối hai process thế nào?", "Kernel tạo một kênh một chiều: process trước ghi vào đầu ghi, process sau đọc đầu đọc; đầy thì ghi chờ, rỗng thì đọc chờ."],
    ["Vì sao `sort` đứng trước `uniq -c`?", "`uniq -c` chỉ gộp các dòng trùng nằm liền nhau, nên phải sort để các dòng giống nhau đứng cạnh."],
    ["Vì sao `cmd | grep x` trong script vẫn thành công khi `cmd` lỗi?", "Exit status của pipeline là của lệnh cuối. Bật `set -o pipefail` để lỗi ở bất kỳ khúc nào làm cả pipeline lỗi."],
  ],
});
