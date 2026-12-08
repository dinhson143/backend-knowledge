BK.topic({
  id: "code-living-docs",
  track: "code",
  section: "code-collab",
  title: "Docs-as-Code & tài liệu sống",
  goal: "Giữ README, docstring và doc trong repo đúng với code bằng review, owner và kiểm tự động",
  needs: ["code-design-doc", "code-deep-modules"],
  tldr: {
    t: "**Docs-as-code**: tài liệu nằm trong repo cạnh code, sửa **cùng PR với code**, qua review và kiểm tự động. Mỗi doc làm một việc, có owner; doc sai thì sửa hoặc xoá.",
    why: "Sách Software Engineering at Google khuyên đối xử với doc như code: để trong source control, có owner, review khi đổi và đổi cùng code. Lỗi của doc theo dõi như bug, doc được định kỳ kiểm lại (https://abseil.io/resources/swe-book/html/ch10.html).",
  },
  story: {
    problem: "README hướng dẫn một lệnh đã đổi tên từ năm ngoái; người mới làm theo, hỏng, và từ đó không ai tin doc nữa.",
    idea: "Đặt doc cạnh code nó mô tả, bắt sửa doc trong cùng PR và cho máy kiểm phần kiểm được.",
    tradeoff: "Doc thành thứ phải review và bảo trì; viết càng nhiều càng nhiều chỗ để lỗi thời.",
  },
  diagrams: [
    {
      src: "content/svg/code-living-docs-lifecycle.svg",
      caption: "Một thay đổi đưa doc đi cùng đường với code: cùng PR, cùng review, CI chạy doctest, merge có ngày review cuối; doc lâu không ai động thì owner sửa, đánh dấu lỗi thời hoặc xoá.",
      source: "https://abseil.io/resources/swe-book/html/ch10.html",
    },
  ],
  table: {
    head: ["Loại doc", "Trả lời câu hỏi", "Đặt ở đâu"],
    rows: [
      {
        cells: ["README", "Thư mục chứa gì, đọc file nào trước, ai maintain.", "Gốc repo và từng thư mục lớn."],
        why: "Đây là ba câu Google style guide đặt cho README tốt; doc chi tiết hơn thì README chỉ trỏ link tới (https://google.github.io/styleguide/docguide/best_practices.html).",
      },
      {
        cells: ["Docstring, reference", "Hàm nhận gì, trả gì, ném lỗi gì, có bẫy nào.", "Ngay trong code, sinh trang reference từ đó."],
        why: "Google coi doc của method là hợp đồng hành vi, và hành vi đã ghi trong doc nên có test kiểm. Phần \"vì sao\" thuộc comment inline, không thuộc docstring (https://google.github.io/styleguide/docguide/best_practices.html). PEP 257: docstring là chuỗi đứng đầu hàm, thành `__doc__` (https://peps.python.org/pep-0257/).",
      },
      {
        cells: ["Comment inline", "Vì sao đoạn code này viết như vậy.", "Cạnh dòng code."],
        why: "Comment nói điều code không tự nói được: ý định, lý do. Xem Module sâu & độ phức tạp.",
      },
      {
        cells: ["How-to, runbook", "Làm việc X thế nào: chạy test, debug, release, xử lý alert.", "Thư mục `docs/` trong repo."],
        why: "Google liệt kê đúng các việc này cho thư mục `docs`: bắt đầu dùng, chạy test, debug output, release (https://google.github.io/styleguide/docguide/best_practices.html). Runbook gắn với alert: xem On-call, runbook & Toil.",
      },
      {
        cells: ["Design doc, ADR", "Vì sao chọn hướng này và đã loại hướng nào.", "Thư mục `docs/` hoặc kho design doc."],
        why: "Code xong thì design doc là bản lưu quyết định, không phải doc hiện trạng; dùng nó mô tả code hiện tại là lạm dụng (https://google.github.io/styleguide/docguide/best_practices.html). Xem Design doc & ADR.",
      },
    ],
  },
  points: [
    {
      t: "**Sửa doc cùng PR với code**; reviewer được quyền đòi cập nhật docstring và README trước khi duyệt.",
      why: "Doc sửa trong cùng change thì không bị bỏ lại, và đoạn doc mới cũng giải thích cho reviewer change đang làm gì (https://google.github.io/styleguide/docguide/best_practices.html). Write the Docs nói docs-as-code còn cho phép chặn merge tính năng chưa có doc (https://www.writethedocs.org/guide/docs-as-code/).",
    },
    {
      t: "**Mỗi doc có owner**; doc không ai sở hữu là doc sắp lỗi thời.",
      why: "Khi Google bỏ wiki nội bộ, khoảng 90% tài liệu không có lượt xem hay lượt sửa nào trong vài tháng trước đó (https://abseil.io/resources/swe-book/html/ch10.html). Gán owner cho `docs/` như cho code: xem Code ownership & CODEOWNERS.",
    },
    {
      t: "**Cho máy kiểm phần kiểm được**: ví dụ trong docstring chạy bằng doctest trong CI.",
      why: "Python ghi một công dụng chính của `doctest` là kiểm docstring còn đúng bằng cách chạy mọi ví dụ tương tác trong đó (https://docs.python.org/3/library/doctest.html). pytest chạy chúng cùng test thường với `--doctest-modules` (https://docs.pytest.org/en/stable/how-to/doctest.html).",
    },
    {
      t: "**Ghi ngày review cuối** và nhắc owner khi doc quá lâu không ai xem lại.",
      why: "Google gắn \"freshness date\" vào doc và gửi email nhắc khi doc không được động tới, ví dụ ba tháng. Doc nằm trong source control nên đổi ngày cũng phải qua code review, và doc được xem lại định kỳ (https://abseil.io/resources/swe-book/html/ch10.html).",
    },
    {
      t: "**Xoá doc chết**; chưa chắc thì đánh dấu lỗi thời và trỏ sang chỗ mới.",
      why: "Doc chết làm người đọc hiểu sai và mất thời gian. Dọn dần: xoá cái chắc chắn sai trước, để lại cái chưa rõ (https://google.github.io/styleguide/docguide/best_practices.html). Ghi \"cái này không còn chạy\" vẫn tốt hơn để doc trông như còn đúng (https://abseil.io/resources/swe-book/html/ch10.html).",
    },
    {
      t: "**Một doc làm một việc**: Diátaxis tách tutorial, how-to, reference và explanation.",
      why: "Diátaxis phân bốn loại theo hai câu hỏi: doc phục vụ hành động hay hiểu biết, phục vụ lúc học hay lúc làm việc (https://diataxis.fr/compass/). Sách của Google khuyên mỗi doc chỉ làm một việc, vì cố cho đủ hết thì mất rõ ràng (https://abseil.io/resources/swe-book/html/ch10.html).",
    },
    {
      t: "**Một nguồn chính**: trỏ link tới hướng dẫn có sẵn thay vì chép lại.",
      why: "Bản chép sẽ lệch khỏi bản gốc khi bản gốc đổi. Google style guide gọi trùng lặp là \"evil\"; doc nằm ngoài repo thì README phải trỏ rõ tới đó (https://google.github.io/styleguide/docguide/best_practices.html).",
    },
  ],
  sections: [
    {
      title: "Một thay đổi đi qua vòng đời doc",
      intro: "Năm bước theo đúng số trong hình; bước 5 quay lại bước 1 khi doc cần sửa.",
      flow: true,
      points: [
        {
          t: "**Sửa doc trong cùng PR** — đổi `slugify()` thì sửa luôn docstring và README.",
          why: "Doc sửa cùng change thì không bị bỏ lại, và đoạn doc mới giải thích cho reviewer change làm gì. Tách sang PR sau thì dễ quên, và giữa hai PR doc đã sai (https://google.github.io/styleguide/docguide/best_practices.html).",
        },
        {
          t: "**Review đòi cập nhật doc** — reviewer và owner của `docs/` duyệt như duyệt code.",
          why: "Docs-as-code cho phép chặn merge tính năng chưa có doc (https://www.writethedocs.org/guide/docs-as-code/). Không có owner thì không ai thấy mình phải giữ doc đúng; xem Code ownership & CODEOWNERS.",
        },
        {
          t: "**CI kiểm phần kiểm được** — doctest chạy ví dụ, CI chạy lệnh README trỏ tới.",
          why: "`doctest` chạy mọi ví dụ tương tác trong docstring, nên đổi hàm mà quên sửa ví dụ thì build đỏ (https://docs.python.org/3/library/doctest.html). pytest gom chúng vào test thường với `--doctest-modules` (https://docs.pytest.org/en/stable/how-to/doctest.html).",
        },
        {
          t: "**Merge kèm ngày review cuối** cho doc.",
          why: "Doc nằm trong source control nên đổi nội dung hay đổi ngày đều phải qua code review. Ngày này là mốc để hệ thống biết doc đã bao lâu không ai xem lại (https://abseil.io/resources/swe-book/html/ch10.html).",
        },
        {
          t: "**Nhắc owner khi doc cũ** — sửa, đánh dấu lỗi thời, hoặc xoá.",
          why: "Google gửi email nhắc khi doc không được động tới, ví dụ ba tháng (https://abseil.io/resources/swe-book/html/ch10.html). Doc chết làm người đọc hiểu sai, nên xoá cái chắc chắn sai trước (https://google.github.io/styleguide/docguide/best_practices.html).",
        },
      ],
    },
    {
      title: "Doc lỗi thời: dấu hiệu và cách chặn",
      table: {
        head: ["Dấu hiệu", "Cách chặn"],
        rows: [
          {
            cells: ["Lệnh trong README không chạy nữa.", "Gom thành một lệnh như `make dev` và cho CI chạy chính lệnh đó."],
            why: "README chỉ trỏ tới lệnh, còn lệnh được CI chạy mỗi PR nên hỏng là biết ngay (suy luận). Xem Reproducible Dev Environment.",
          },
          ["Ví dụ trong docstring in sai kết quả.", "Chạy doctest trong CI để ví dụ sai làm build đỏ."],
          {
            cells: ["Doc nằm ở wiki, người dùng thấy sai mà không sửa được.", "Chuyển doc vào repo, có owner và sửa qua PR."],
            why: "Google gặp đúng chuyện này với wiki: người sửa được doc không phải người dùng nó, nên doc sai không được báo hay sửa (https://abseil.io/resources/swe-book/html/ch10.html).",
          },
          ["Hai doc nói hai cách khác nhau.", "Chọn một bản chính, gộp bản kia vào rồi đánh dấu lỗi thời."],
          ["Design doc được dùng để mô tả code hiện tại.", "Ghi rõ đó là bản lưu quyết định; hiện trạng để ở README và reference."],
        ],
      },
    },
    {
      title: "Ví dụ Python: docstring tự kiểm bằng doctest",
      intro: "Chạy `python -m doctest -v slug.py`: cả 2 ví dụ đều passed.",
      code: {
        lang: "python",
        lines: [
          "def slugify(title: str) -> str:",
          ["    \"\"\"Đổi tiêu đề thành slug dùng trong URL.", "Dòng tóm tắt đứng một mình, theo PEP 257."],
          "",
          ["    >>> slugify(\"Hello World\")", "Ví dụ vừa là doc vừa là test."],
          "    'hello-world'",
          "    >>> slugify(\"  Many   spaces \")",
          ["    'many-spaces'", "Đổi hàm mà quên sửa ví dụ thì doctest đỏ."],
          "    \"\"\"",
          "    return \"-\".join(title.lower().split())",
        ],
      },
    },
  ],
  tips: [
    "Được hỏi giữ doc khỏi lỗi thời: đặt doc trong repo, sửa cùng PR, có owner, cho CI chạy ví dụ, xoá doc chết.",
  ],
  cards: [
    ["Vì sao tách docstring khỏi comment inline?", "Hai thứ phục vụ hai người đọc. Docstring là hợp đồng cho người gọi: nhận gì, trả gì, lỗi gì. Comment inline giải thích vì sao code viết như vậy."],
    ["Vì sao doc nên nằm trong repo thay vì wiki?", "Doc được sửa cùng PR với code, có review và owner; wiki không có owner nên lỗi thời mà không ai sửa."],
    ["Vì sao chạy ví dụ trong docstring bằng doctest trong CI?", "Đổi hàm mà quên sửa ví dụ thì build đỏ, nên doc không lặng lẽ sai."],
  ],
});
