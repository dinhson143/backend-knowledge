BK.topic({
  id: "pl-linking-loading",
  track: "cs",
  section: "cs-lang",
  title: "Compile, Link & Load",
  goal: "Phân biệt static và dynamic link và giải thích vì sao wheel build riêng cho từng nền tảng",
  needs: ["pl-compile-vs-interpret", "os-process-lifecycle"],
  tldr: {
    t: "Compiler tạo object file; **linker** nối chúng và gán địa chỉ; **loader** nạp file chạy vào bộ nhớ. Thư viện static nằm trong file chạy, dynamic (shared) nạp lúc chạy.",
    why: "Linker làm hai việc: symbol resolution, tức khớp mỗi tham chiếu symbol với một định nghĩa, và relocation, tức gán địa chỉ cuối rồi sửa mọi chỗ dùng. Static nhúng mã vào file chạy nên file lớn hơn nhưng không phụ thuộc máy; dynamic dùng chung một bản trên đĩa và RAM nhưng thiếu hoặc lệch phiên bản lúc chạy là lỗi (https://www.cs.cmu.edu/~213/lectures/07-linking.pdf).",
  },
  story: {
    problem: "Package Python có C extension cài được trên máy này nhưng báo lỗi không nạp được thư viện trên máy khác.",
    idea: "C extension là shared library gắn với bản Python, kiến trúc CPU và hệ điều hành; tên wheel ghi rõ cả ba.",
    tradeoff: "Dynamic link nhỏ và vá được một chỗ, nhưng máy chạy phải có đúng thư viện, đúng phiên bản.",
  },
  diagrams: [
    {
      src: "content/svg/pl-linking-loading-build-to-run.svg",
      caption: "Linker chép mã thư viện static vào file chạy, còn thư viện dynamic chỉ được ghi tên rồi dynamic linker tìm và map nó vào process lúc chạy.",
      source: "https://www.cs.cmu.edu/~213/lectures/07-linking.pdf",
    },
  ],
  table: {
    head: ["Khía cạnh", "Static link", "Dynamic link"],
    rows: [
      {
        cells: ["Mã thư viện", "Chép vào file chạy", "Nằm ở file `.so` riêng"],
        why: "Static library lặp lại mã trong từng file chạy và trong bộ nhớ khi chạy (https://www.cs.cmu.edu/~213/lectures/07-linking.pdf).",
      },
      ["Vá lỗi thư viện", "Phải link lại từng chương trình", "Thay thư viện, chương trình giữ nguyên"],
      ["Thiếu thư viện lúc chạy", "Không xảy ra", "Có thể xảy ra"],
    ],
  },
  points: [
    {
      t: "**Symbol resolution**: mỗi tham chiếu tới hàm hoặc biến toàn cục phải khớp đúng một định nghĩa trong symbol table (https://www.cs.cmu.edu/~213/lectures/07-linking.pdf).",
      why: "Không có định nghĩa thì linker báo undefined symbol; có hai định nghĩa mạnh thì báo trùng.",
    },
    "**Relocation**: linker dời symbol từ vị trí tương đối trong file `.o` sang địa chỉ cuối cùng và sửa mọi chỗ tham chiếu (https://www.cs.cmu.edu/~213/lectures/07-linking.pdf).",
    {
      t: "**Shared object** (`.so`, `.dll` trên Windows) nạp lúc khởi động hoặc sau đó bằng `dlopen()`. Trên Linux, dynamic linker `ld-linux.so` nạp (https://www.cs.cmu.edu/~213/lectures/07-linking.pdf).",
      why: "Nạp lúc chạy cho phép nhiều process dùng chung một bản mã thư viện trong RAM (https://www.cs.cmu.edu/~213/lectures/07-linking.pdf).",
    },
    {
      t: "**Thứ tự tìm thư viện** của dynamic linker: `DT_RPATH`, `LD_LIBRARY_PATH`, `DT_RUNPATH`, `/etc/ld.so.cache`, rồi `/lib` và `/usr/lib`. `LD_DEBUG=libs` in đường dẫn tìm (https://man7.org/linux/man-pages/man8/ld.so.8.html).",
      why: "`DT_RPATH` chỉ được xét khi binary không có `DT_RUNPATH`, và `LD_LIBRARY_PATH` bị bỏ qua ở chế độ secure-execution (https://man7.org/linux/man-pages/man8/ld.so.8.html). Lỗi không tìm thấy thư viện là lỗi của bước nạp, không phải lỗi build.",
    },
    {
      t: "**ABI** (Application Binary Interface): giao diện nhị phân của mã biên dịch. Tag ABI của wheel cho biết extension cần ABI Python nào (https://packaging.python.org/en/latest/specifications/platform-compatibility-tags/).",
      why: "Extension gọi thẳng vào cấu trúc bên trong của interpreter, nên khác bản Python có thể khác ABI. `abi3` là tên của stable ABI CPython (https://packaging.python.org/en/latest/specifications/platform-compatibility-tags/).",
    },
    {
      t: "Tên wheel có dạng `tên-phiên bản-python tag-abi tag-platform tag`. Wheel thuần Python dùng `py3-none-any`; C extension gắn với nền tảng như `manylinux_2_28_x86_64` (https://packaging.python.org/en/latest/specifications/platform-compatibility-tags/).",
      why: "Trong `manylinux_x_y`, x và y là phiên bản glibc tối thiểu. Distro dùng musl thay glibc, như Alpine, cần wheel `musllinux_x_y`; không có wheel khớp thì pip build từ source (https://packaging.python.org/en/latest/specifications/platform-compatibility-tags/).",
    },
  ],
  sections: [
    {
      title: "Từ source tới process",
      flow: true,
      points: [
        {
          t: "**Compiler dịch từng file** `.c` thành object file `.o`.",
          why: "Mỗi file `.o` có mã và symbol table, nhưng địa chỉ còn tương đối, và tham chiếu sang file khác chưa được khớp.",
        },
        {
          t: "**Linker khớp symbol**: mỗi tham chiếu khớp đúng một định nghĩa.",
          why: "Không có định nghĩa thì báo undefined symbol; có hai định nghĩa mạnh thì báo trùng (https://www.cs.cmu.edu/~213/lectures/07-linking.pdf). Mã từ thư viện static được chép vào ở bước này.",
        },
        {
          t: "**Relocation** gán địa chỉ cuối và sửa mọi chỗ tham chiếu, ra file chạy.",
          why: "Thư viện dynamic không được chép, chỉ ghi tên vào file chạy. Vì vậy file nhỏ hơn nhưng máy chạy phải có thư viện đó.",
        },
        {
          t: "**Dynamic linker tìm `.so`** theo thứ tự đường tìm khi chương trình khởi động.",
          why: "Thứ tự: `DT_RPATH` (khi không có `DT_RUNPATH`), `LD_LIBRARY_PATH`, `DT_RUNPATH`, `/etc/ld.so.cache`, rồi `/lib`, `/usr/lib` (https://man7.org/linux/man-pages/man8/ld.so.8.html). Không thấy là lỗi nạp, không phải lỗi build.",
        },
        {
          t: "**Thư viện được map vào process**; nhiều process dùng chung một bản mã.",
          why: "Nạp lúc chạy cho phép dùng chung mã trong RAM và vá thư viện mà không link lại chương trình (https://www.cs.cmu.edu/~213/lectures/07-linking.pdf).",
        },
      ],
    },
    {
      title: "Ví dụ: đọc tag của wheel và hậu tố extension (Python 3.14)",
      code: {
        lang: "python",
        lines: [
            "import importlib.machinery",
            "",
            "def parse_wheel(name):",
            "    stem = name.removesuffix(\".whl\")",
            ["    dist, version, py, abi, plat = stem.split(\"-\")", "Tên wheel: tên-phiên bản-python tag-abi tag-platform tag."],
            "    return py, abi, plat",
            "",
            ["assert parse_wheel(\"pure_lib-1.0-py3-none-any.whl\") == (\"py3\", \"none\", \"any\")", "Thuần Python: chạy mọi nơi."],
            "cext = parse_wheel(\"fast_ext-2.1-cp314-cp314-manylinux_2_28_x86_64.whl\")",
            ["assert cext == (\"cp314\", \"cp314\", \"manylinux_2_28_x86_64\")", "C extension: gắn với bản CPython và nền tảng."],
            "",
            "suffixes = importlib.machinery.EXTENSION_SUFFIXES",
            ["print(suffixes)", "Ví dụ trên Windows: ['.cp314-win_amd64.pyd', '.pyd']; Linux: ['.cpython-314-x86_64-linux-gnu.so', ...]."],
            "assert all(s.endswith((\".so\", \".pyd\")) for s in suffixes)",
        ],
      },
    },
  ],
  tips: [
    "Lỗi không nạp được thư viện: kiểm thư viện có trên máy, đúng phiên bản, và nằm trong đường tìm của dynamic linker.",
    "Nhắc pip chọn wheel theo tag; không có wheel khớp thì phải build từ source và cần compiler.",
  ],
  cards: [
    ["Static link khác dynamic link thế nào?", "Static chép mã thư viện vào file chạy lúc link; dynamic nạp file `.so` lúc chạy nên nhỏ hơn, cần đúng thư viện trên máy."],
    ["Linker làm hai việc nào?", "Symbol resolution (khớp tham chiếu với định nghĩa) và relocation (gán địa chỉ cuối, sửa chỗ tham chiếu)."],
    ["Vì sao C extension cần wheel riêng cho từng nền tảng?", "Nó là mã máy gắn với ABI của Python, kiến trúc CPU và hệ điều hành; tag trong tên wheel ghi cả ba."],
  ],
});
